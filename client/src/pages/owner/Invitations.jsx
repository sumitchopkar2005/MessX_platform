import { useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Check, Copy, MessageCircle, Plus, RefreshCw, Send, UserPlus, X } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { formatDate, money, todayKey } from '../../lib/utils';
import {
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
} from '../../components/ui';

const EMPTY_FORM = { name: '', email: '', phone: '', plan: '', joiningDate: todayKey() };
const EMPTY_INVITATION_LIST = [];

function DeliveryChip({ label, state }) {
  const tone =
    state?.status === 'sent'
      ? 'text-emerald-600 bg-emerald-50'
      : state?.status === 'simulated'
        ? 'text-amber-600 bg-amber-50'
        : state?.status === 'failed'
          ? 'text-rose-600 bg-rose-50'
          : 'text-slate-400 bg-slate-100';
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}
      title={state?.error || state?.status}
    >
      {label}: {state?.status || 'not sent'}
    </span>
  );
}

export default function Invitations() {
  const { data, loading, reload } = useApi('/invitations');
  const { data: plansData } = useApi('/plans');
  const [tab, setTab] = useState('pending');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const invitations = data?.invitations ?? EMPTY_INVITATION_LIST;
  const plans = plansData?.plans || [];

  const counts = useMemo(
    () => ({
      pending: invitations.filter((i) => i.status === 'pending').length,
      accepted: invitations.filter((i) => i.status === 'accepted').length,
    }),
    [invitations]
  );

  const filtered = invitations.filter((i) => tab === 'all' || i.status === tab);

  const openInvite = () => {
    setForm({
      ...EMPTY_FORM,
      plan: plans.find((p) => p.isDefault && p.isActive)?._id || plans.find((p) => p.isActive)?._id || '',
    });
    setError('');
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { data: res } = await api.post('/invitations', form);
      setCreated(res.invitation);
      setOpen(false);
      setForm(EMPTY_FORM);
      reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not send invitation'));
    } finally {
      setSaving(false);
    }
  };

  const resend = async (invitation) => {
    setBusyId(invitation._id);
    try {
      await api.post(`/invitations/${invitation._id}/resend`);
      toast.success('Invitation sent again');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const revoke = async () => {
    setBusyId(confirm._id);
    try {
      await api.delete(`/invitations/${confirm._id}`);
      toast.success('Invitation revoked');
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const copyLink = (link) => {
    navigator.clipboard?.writeText(link);
    toast.success('Invitation link copied');
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="People"
        title="Invitations"
        subtitle="Invite members by email and WhatsApp. They set their own password and join instantly."
        actions={
          <Button variant="brand" icon={Plus} onClick={openInvite}>
            Invite member
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total invites" value={invitations.length} icon={Send} tone="ink" />
        <StatCard label="Pending" value={counts.pending} icon={UserPlus} tone="amber" />
        <StatCard label="Accepted" value={counts.accepted} icon={Check} tone="green" />
        <StatCard
          label="Default plan"
          value={plans.find((p) => p.isDefault)?.name || '—'}
          icon={UserPlus}
          tone="brand"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'pending', label: 'Pending', count: counts.pending },
              { value: 'accepted', label: 'Accepted', count: counts.accepted },
              { value: 'all', label: 'All', count: invitations.length },
            ]}
          />
        </div>

        {loading && !data ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-20" />
            ))}
          </div>
        ) : !filtered.length ? (
          <EmptyState
            icon={UserPlus}
            title="No invitations here"
            description="Invite a member and they will receive an email and WhatsApp message with a secure sign-up link."
            action={
              <Button variant="brand" icon={Plus} onClick={openInvite}>
                Invite member
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((inv) => (
              <div key={inv._id} className="p-4 sm:px-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-ink">{inv.name}</h3>
                      <Badge status={inv.status} />
                      {inv.status === 'pending' && new Date(inv.expiresAt) < new Date() && (
                        <Badge tone="red">Expired</Badge>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {inv.email}
                      {inv.phone ? ` · ${inv.phone}` : ''}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {inv.plan ? `${inv.plan.name} · ${money(inv.plan.monthlyFee)}/mo` : 'No plan'} · joining{' '}
                      {formatDate(inv.joiningDate)} · expires {formatDate(inv.expiresAt)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <DeliveryChip label="Email" state={inv.delivery?.email} />
                      <DeliveryChip label="WhatsApp" state={inv.delivery?.whatsapp} />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {inv.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Copy link"
                          onClick={() => copyLink(inv.inviteUrl)}
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <a
                          className="icon-btn text-emerald-600"
                          title="Share on WhatsApp"
                          href={inv.whatsappShareUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                        </a>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={RefreshCw}
                          loading={busyId === inv._id}
                          onClick={() => resend(inv)}
                        >
                          Resend
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={X}
                          className="text-rose-600"
                          onClick={() => setConfirm(inv)}
                        >
                          Revoke
                        </Button>
                      </>
                    )}
                    {inv.status === 'accepted' && (
                      <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-700">
                        Accepted {formatDate(inv.acceptedAt)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Invite a member"
        subtitle="They will receive an email and WhatsApp message with a secure link."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" icon={Send} loading={saving} onClick={submit}>
              Send invitation
            </Button>
          </>
        }
      >
        <form onSubmit={submit} className="space-y-4">
          <FieldRow>
            <Input
              label="Full name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Priya Nair"
            />
            <Input
              label="Email address"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="priya@example.com"
            />
          </FieldRow>
          <FieldRow>
            <Input
              label="WhatsApp number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="98765 43210"
              hint="Used to deliver the WhatsApp invite"
            />
            <Select
              label="Subscription plan"
              value={form.plan}
              onChange={(e) => setForm({ ...form, plan: e.target.value })}
            >
              <option value="">Default plan</option>
              {plans
                .filter((p) => p.isActive)
                .map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name} — {money(p.monthlyFee)}/mo
                  </option>
                ))}
            </Select>
          </FieldRow>
          <Input
            label="Joining date"
            type="date"
            value={form.joiningDate}
            onChange={(e) => setForm({ ...form, joiningDate: e.target.value })}
          />
          <div className="rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
            The invitation is valid for 7 days. When accepted, the member’s first invoice is generated
            automatically from the joining date.
          </div>
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </form>
      </Modal>

      <Modal
        open={!!created}
        onClose={() => setCreated(null)}
        title="Invitation sent"
        subtitle={created ? `For ${created.name}` : ''}
        size="sm"
        footer={
          <Button variant="brand" onClick={() => setCreated(null)}>
            Done
          </Button>
        }
      >
        {created && (
          <div className="space-y-3">
            <div className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
              <p className="break-all font-mono text-[11px] text-ink">{created.inviteUrl}</p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="ghost" icon={Copy} onClick={() => copyLink(created.inviteUrl)}>
                Copy link
              </Button>
              <a
                href={created.whatsappShareUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost justify-center"
              >
                <MessageCircle className="h-4 w-4" /> WhatsApp
              </a>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <DeliveryChip label="Email" state={created.delivery?.email} />
              <DeliveryChip label="WhatsApp" state={created.delivery?.whatsapp} />
            </div>
            <p className="text-[11px] leading-relaxed text-slate-400">
              Without email/WhatsApp credentials configured, MessX simulates delivery — share the secure link
              manually.
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={revoke}
        loading={busyId === confirm?._id}
        title="Revoke invitation?"
        message={`${confirm?.name} will no longer be able to use this invitation link.`}
        confirmLabel="Revoke invitation"
      />
    </div>
  );
}
