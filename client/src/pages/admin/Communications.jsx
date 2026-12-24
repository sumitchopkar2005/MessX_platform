import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Ban,
  Eye,
  Mail,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  Send,
  Smartphone,
  Trash2,
} from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Button,
  ConfirmDialog,
  Drawer,
  Input,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  Tabs,
  Textarea,
} from '../../components/ui';
import { cn, formatDateTime, relativeTime } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: 'Drafts' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'sent', label: 'Sent' },
  { value: 'cancelled', label: 'Cancelled' },
];

const AUDIENCES = [
  ['all_owners', 'All owners'],
  ['selected_messes', 'Selected messes'],
  ['all_members', 'All members'],
];

const TYPES = [
  ['announcement', 'Announcement'],
  ['maintenance', 'Maintenance'],
  ['billing', 'Billing'],
  ['update', 'Product update'],
];

const CHANNEL_META = [
  ['inapp', 'In-app', Smartphone],
  ['email', 'Email', Mail],
  ['whatsapp', 'WhatsApp', MessageCircle],
  ['push', 'Push', Smartphone],
];

const emptyForm = {
  title: '',
  body: '',
  type: 'announcement',
  audience: 'all_owners',
  channels: ['inapp', 'email'],
  messes: [],
  scheduledAt: '',
};

function CampaignDetail({ campaign, onClose }) {
  const { data, loading, error } = useApi(`/admin/communications/${campaign._id}`);
  const stats = data?.stats || campaign.stats || {};
  return (
    <Drawer
      open
      onClose={onClose}
      title={data?.campaign?.title || campaign.title}
      subtitle={`${campaign.type} · ${campaign.audience?.replace(/_/g, ' ')}`}
    >
      {loading && !data ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="p-5 text-sm text-rose-600">{error}</p>
      ) : (
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <SbBadge status={campaign.status} />
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold capitalize text-slate-500">
              {campaign.type}
            </span>
            <span className="text-[10px] text-slate-400">
              by {data.campaign.createdBy?.name || 'SuperAdmin'}
            </span>
          </div>
          <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-700">
            {data.campaign.body}
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Audience</p>
              <p className="mt-1 text-xs font-semibold capitalize text-slate-700">
                {data.campaign.audience.replace(/_/g, ' ')}
              </p>
              {data.campaign.audience === 'selected_messes' && (
                <p className="text-[10px] text-slate-400">
                  {data.campaign.messes?.map((m) => m.name).join(', ')}
                </p>
              )}
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Schedule</p>
              <p className="mt-1 text-xs font-semibold text-slate-700">
                {data.campaign.scheduledAt ? formatDateTime(data.campaign.scheduledAt) : 'Immediate'}
              </p>
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Channels</h3>
            <div className="flex flex-wrap gap-2">
              {data.campaign.channels.map((channel) => (
                <span
                  key={channel}
                  className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold capitalize text-brand-700"
                >
                  {channel}
                </span>
              ))}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Delivery performance
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['In-app delivered', stats.delivered],
                ['Read', stats.read],
                ['Email sent', stats.emailSent],
                ['Email failed', stats.emailFailed],
                ['WhatsApp sent', stats.whatsappSent],
                ['Push sent', stats.pushSent],
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="flex justify-between rounded-lg bg-slate-50 px-2.5 py-2 text-[11px]"
                >
                  <span className="text-slate-500">{label}</span>
                  <span className="font-bold text-ink">{value || 0}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Recipients ({data.recipients?.length || 0})
            </h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.recipients?.length ? (
                data.recipients.slice(0, 20).map((recipient) => (
                  <div key={recipient._id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-[11px] font-semibold text-slate-700">
                        {recipient.user?.name || 'Recipient'}
                      </p>
                      <p className="truncate text-[10px] text-slate-400">{recipient.user?.email}</p>
                    </div>
                    <span
                      className={cn('text-[10px]', recipient.readAt ? 'text-emerald-600' : 'text-slate-400')}
                    >
                      {recipient.readAt ? 'Read' : 'Delivered'}
                    </span>
                  </div>
                ))
              ) : (
                <p className="p-3 text-xs text-slate-500">No delivery records yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}

export default function AdminCommunications() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [composeOpen, setComposeOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [sendTarget, setSendTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const query = new URLSearchParams({ page, limit: 15, status, search: debouncedSearch }).toString();
  const { data, loading, error, reload } = useApi(`/admin/communications?${query}`);
  const { data: messTargets } = useApi('/admin/communications/targets/messes');
  const { data: settingsData } = useApi('/admin/settings');

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const summary = useMemo(() => data?.summary || {}, [data]);
  const channels = settingsData?.channels;

  const openCompose = () => {
    setEditing(null);
    setForm(emptyForm);
    setComposeOpen(true);
  };

  const openEdit = (campaign) => {
    setEditing(campaign);
    setForm({
      title: campaign.title || '',
      body: campaign.body || '',
      type: campaign.type || 'announcement',
      audience: campaign.audience || 'all_owners',
      channels: campaign.channels?.length ? campaign.channels : ['inapp'],
      messes: (campaign.messes || []).map((m) => (typeof m === 'string' ? m : m._id)),
      scheduledAt: campaign.scheduledAt ? new Date(campaign.scheduledAt).toISOString().slice(0, 16) : '',
    });
    setComposeOpen(true);
  };

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const toggleChannel = (channel) => {
    setForm((f) => ({
      ...f,
      channels: f.channels.includes(channel)
        ? f.channels.filter((c) => c !== channel)
        : [...f.channels, channel],
    }));
  };

  const saveCampaign = async (sendNow = false) => {
    if (!form.title.trim() || !form.body.trim()) return toast.error('Title and message are required');
    if (!form.channels.length) return toast.error('Choose at least one delivery channel');
    if (form.audience === 'selected_messes' && !form.messes.length)
      return toast.error('Select at least one mess');
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        body: form.body,
        type: form.type,
        audience: form.audience,
        channels: form.channels,
        messes: form.audience === 'selected_messes' ? form.messes : [],
        scheduledAt: form.scheduledAt || undefined,
        ...(sendNow ? { sendNow: true } : {}),
      };
      if (editing) {
        await api.put(`/admin/communications/${editing._id}`, {
          title: payload.title,
          body: payload.body,
          type: payload.type,
          audience: payload.audience,
          channels: payload.channels,
          messes: payload.messes,
          scheduledAt: form.scheduledAt || null,
        });
        toast.success('Campaign updated');
      } else {
        const { data: result } = await api.post('/admin/communications', payload);
        toast.success(result.message || 'Campaign saved');
      }
      setComposeOpen(false);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const sendCampaign = async () => {
    if (!sendTarget) return;
    setSaving(true);
    try {
      const { data: result } = await api.post(`/admin/communications/${sendTarget._id}/send`);
      toast.success(result.message || 'Campaign sent');
      setSendTarget(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const cancelCampaign = async () => {
    if (!cancelTarget) return;
    setSaving(true);
    try {
      await api.post(`/admin/communications/${cancelTarget._id}/cancel`);
      toast.success('Campaign cancelled');
      setCancelTarget(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const deleteCampaign = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.delete(`/admin/communications/${deleteTarget._id}`);
      toast.success('Campaign deleted');
      setDeleteTarget(null);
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
        eyebrow="Engagement"
        title="Communications"
        subtitle="Announcements, maintenance notices, billing updates and product news across the platform."
        actions={
          <Button variant="brand" icon={Plus} onClick={openCompose}>
            New campaign
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Drafts" value={summary.draft || 0} hint="Waiting to send" icon={Pencil} tone="ink" />
        <StatCard
          label="Scheduled"
          value={summary.scheduled || 0}
          hint="Queued campaigns"
          icon={Megaphone}
          tone="brand"
        />
        <StatCard
          label="Sent"
          value={summary.sent || 0}
          hint="Delivered announcements"
          icon={Send}
          tone="green"
        />
        <StatCard
          label="Cancelled"
          value={summary.cancelled || 0}
          hint="Stopped before delivery"
          icon={Ban}
          tone="amber"
        />
      </div>

      {channels && (
        <div className="mb-5 flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[11px]">
          <span className="font-bold uppercase tracking-wide text-slate-400">Delivery providers:</span>
          {Object.entries({ email: channels.email, whatsapp: channels.whatsapp, push: channels.push }).map(
            ([key, channel]) => (
              <span
                key={key}
                className={cn(
                  'rounded-full px-2.5 py-1 font-semibold capitalize',
                  channel?.configured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                )}
              >
                {key} {channel?.configured ? 'configured' : 'not configured'}
              </span>
            )
          )}
          <span className="text-slate-400">
            Unconfigured channels are simulated or skipped and labelled in delivery stats.
          </span>
        </div>
      )}

      <div className="card mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search campaign title or message…"
            className="lg:w-[350px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Campaign</th>
                <th className="px-4 py-3">Audience</th>
                <th className="px-4 py-3">Channels</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3">Performance</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr>
                  <td colSpan="7">
                    <LoadingRows rows={6} cols={6} />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="7" className="px-5 py-12 text-center text-sm text-rose-600">
                    {error}
                  </td>
                </tr>
              ) : !data?.items?.length ? (
                <tr>
                  <td colSpan="7">
                    <NoRows
                      title="No campaigns yet"
                      description="Create an announcement to reach owners or members."
                    />
                  </td>
                </tr>
              ) : (
                data.items.map((campaign) => (
                  <tr key={campaign._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => setDetail(campaign)}
                        className="max-w-[280px] text-left"
                      >
                        <p className="truncate text-sm font-bold text-ink hover:text-brand-600">
                          {campaign.title}
                        </p>
                        <p className="truncate text-[11px] text-slate-500">{campaign.body}</p>
                        <p className="mt-0.5 text-[10px] capitalize text-slate-400">
                          {campaign.type} · {relativeTime(campaign.createdAt)}
                        </p>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-[11px] font-semibold capitalize text-slate-700">
                        {campaign.audience.replace(/_/g, ' ')}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        {campaign.audience === 'selected_messes'
                          ? `${campaign.messes?.length || 0} messes`
                          : 'Platform-wide'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {campaign.channels.map((channel) => (
                          <span
                            key={channel}
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-semibold capitalize text-slate-500"
                          >
                            {channel}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={campaign.status} />
                    </td>
                    <td className="px-4 py-3.5 text-[10px] text-slate-500">
                      {campaign.scheduledAt ? formatDateTime(campaign.scheduledAt) : 'Immediate'}
                    </td>
                    <td className="px-4 py-3.5">
                      {campaign.stats ? (
                        <>
                          <p className="text-[11px] font-semibold text-slate-700">
                            {campaign.stats.delivered || 0} / {campaign.stats.recipients || 0} delivered
                          </p>
                          <p className="text-[10px] text-slate-400">{campaign.stats.read || 0} read</p>
                        </>
                      ) : (
                        <span className="text-[10px] text-slate-400">Not sent</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="icon-btn h-8 w-8"
                          title="View campaign"
                          onClick={() => setDetail(campaign)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {['draft', 'scheduled'].includes(campaign.status) && (
                          <button
                            type="button"
                            className="icon-btn h-8 w-8"
                            title="Edit campaign"
                            onClick={() => openEdit(campaign)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {['draft', 'scheduled', 'failed'].includes(campaign.status) && (
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 text-brand-600"
                            title="Send campaign"
                            onClick={() => setSendTarget(campaign)}
                          >
                            <Send className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {['draft', 'scheduled'].includes(campaign.status) && (
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 text-amber-600"
                            title="Cancel campaign"
                            onClick={() => setCancelTarget(campaign)}
                          >
                            <Ban className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {['draft', 'scheduled', 'cancelled'].includes(campaign.status) && (
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                            title="Delete campaign"
                            onClick={() => setDeleteTarget(campaign)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </div>

      {detail && <CampaignDetail campaign={detail} onClose={() => setDetail(null)} />}

      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title={editing ? 'Edit campaign' : 'New campaign'}
        subtitle={
          editing ? editing.title : 'Reach owners and members across in-app, email, WhatsApp or push.'
        }
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setComposeOpen(false)}>
              Cancel
            </Button>
            <Button variant="ghost" loading={saving} onClick={() => saveCampaign(false)}>
              {editing ? 'Save changes' : 'Save draft'}
            </Button>
            {!editing && (
              <Button variant="brand" icon={Send} loading={saving} onClick={() => saveCampaign(true)}>
                Send now
              </Button>
            )}
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Campaign title"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            placeholder="Scheduled maintenance on Sunday"
          />
          <Textarea
            label="Message"
            value={form.body}
            onChange={(e) => set('body', e.target.value)}
            placeholder="Write the announcement members or owners will receive…"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Category</p>
              <Select value={form.type} onChange={(e) => set('type', e.target.value)}>
                {TYPES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <p className="label">Audience</p>
              <Select value={form.audience} onChange={(e) => set('audience', e.target.value)}>
                {AUDIENCES.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          {form.audience === 'selected_messes' && (
            <div>
              <p className="label">Select messes</p>
              <div className="max-h-40 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                {(messTargets?.items || []).map((mess) => (
                  <label
                    key={mess._id}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={form.messes.includes(mess._id)}
                      onChange={(e) =>
                        set(
                          'messes',
                          e.target.checked
                            ? [...form.messes, mess._id]
                            : form.messes.filter((id) => id !== mess._id)
                        )
                      }
                    />
                    <span className="font-semibold">{mess.name}</span>
                    <span className="text-[10px] text-slate-400">
                      {mess.city} · {mess.owner?.name}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div>
            <p className="label">Delivery channels</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CHANNEL_META.map(([value, label, Icon]) => (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-xl border p-2.5 text-xs font-semibold',
                    form.channels.includes(value)
                      ? 'border-brand-300 bg-brand-50/50 text-brand-700'
                      : 'border-slate-200 text-slate-500'
                  )}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={form.channels.includes(value)}
                    onChange={() => toggleChannel(value)}
                  />
                  <Icon className="h-3.5 w-3.5" /> {label}
                </label>
              ))}
            </div>
          </div>
          <Input
            label="Schedule for later (optional)"
            type="datetime-local"
            value={form.scheduledAt}
            onChange={(e) => set('scheduledAt', e.target.value)}
          />
          <p className="text-[11px] text-slate-400">
            Leaving the schedule empty saves a draft. Sending now ignores the schedule.
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(sendTarget)}
        onClose={() => setSendTarget(null)}
        onConfirm={sendCampaign}
        title="Send this campaign now?"
        message={`"${sendTarget?.title || ''}" will be delivered to ${sendTarget?.audience?.replace(/_/g, ' ') || 'the selected audience'} across ${sendTarget?.channels?.join(', ') || 'selected channels'}. This cannot be undone.`}
        confirmLabel="Send campaign"
        loading={saving}
        danger={false}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={cancelCampaign}
        title="Cancel campaign?"
        message={`"${cancelTarget?.title || ''}" will be cancelled and will not be delivered.`}
        confirmLabel="Cancel campaign"
        loading={saving}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={deleteCampaign}
        title="Delete campaign?"
        message={`"${deleteTarget?.title || ''}" will be permanently deleted.`}
        confirmLabel="Delete campaign"
        loading={saving}
      />
    </div>
  );
}
