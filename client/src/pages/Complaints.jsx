import { useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  MessageSquare,
  MessageSquareWarning,
  Plus,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import api, { errorMessage } from '../lib/api';
import { formatDateTime, prettyStatus } from '../lib/utils';
import {
  Avatar,
  Badge,
  Button,
  Drawer,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  Tabs,
  Textarea,
} from '../components/ui';

const CATEGORIES = [
  ['food_quality', 'Food quality'],
  ['hygiene', 'Hygiene'],
  ['staff_behaviour', 'Staff behaviour'],
  ['billing', 'Billing'],
  ['facilities', 'Facilities'],
  ['other', 'Other'],
];

const PRIORITY_TONE = { low: 'badge-slate', medium: 'badge-amber', high: 'badge-red', urgent: 'badge-red' };

export default function Complaints() {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const { data, loading, reload } = useApi('/complaints');
  const [tab, setTab] = useState('active');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({
    category: 'food_quality',
    subject: '',
    description: '',
    priority: 'medium',
  });
  const [saving, setSaving] = useState(false);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);

  const complaints = data?.complaints || [];
  const filtered = complaints.filter((c) => {
    if (tab === 'all') return true;
    if (tab === 'active') return ['open', 'in_progress'].includes(c.status);
    return c.status === tab;
  });

  const stats = {
    open: complaints.filter((c) => c.status === 'open').length,
    inProgress: complaints.filter((c) => c.status === 'in_progress').length,
    resolved: complaints.filter((c) => c.status === 'resolved' || c.status === 'closed').length,
  };

  const submit = async () => {
    if (!form.subject.trim() || !form.description.trim()) return toast.error('Add a subject and description');
    setSaving(true);
    try {
      await api.post('/complaints', form);
      toast.success('Complaint sent to the mess owner');
      setOpen(false);
      setForm({ category: 'food_quality', subject: '', description: '', priority: 'medium' });
      reload();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not submit complaint'));
    } finally {
      setSaving(false);
    }
  };

  const sendReply = async () => {
    if (!reply.trim()) return;
    setSending(true);
    try {
      const { data: res } = await api.post(`/complaints/${selected._id}/messages`, { message: reply });
      setSelected(res.complaint);
      setReply('');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const changeStatus = async (status) => {
    try {
      const { data: res } = await api.patch(`/complaints/${selected._id}`, { status });
      setSelected(res.complaint);
      toast.success(`Complaint marked ${prettyStatus(status).toLowerCase()}`);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Community"
        title="Complaints"
        subtitle={
          isOwner
            ? 'Listen, respond and resolve. Members are notified on every update.'
            : 'Raise an issue and follow the conversation with your mess owner.'
        }
        actions={
          !isOwner && (
            <Button variant="brand" icon={Plus} onClick={() => setOpen(true)}>
              New complaint
            </Button>
          )
        }
      />

      {isOwner && (
        <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Open" value={stats.open} icon={AlertCircle} tone={stats.open ? 'red' : 'green'} />
          <StatCard label="In progress" value={stats.inProgress} icon={Clock} tone="amber" />
          <StatCard label="Resolved" value={stats.resolved} icon={CheckCircle2} tone="green" />
          <StatCard label="Total" value={complaints.length} icon={MessageSquareWarning} tone="ink" />
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 p-4">
          <Tabs
            value={tab}
            onChange={setTab}
            tabs={[
              { value: 'active', label: 'Active', count: stats.open + stats.inProgress },
              {
                value: 'resolved',
                label: 'Resolved',
                count: complaints.filter((c) => c.status === 'resolved').length,
              },
              { value: 'all', label: 'All', count: complaints.length },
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
            icon={MessageSquare}
            title="No complaints here"
            description={
              isOwner
                ? 'When members raise concerns, they appear here for you to resolve.'
                : 'Everything looks good. If something is wrong, let the mess owner know.'
            }
            action={
              !isOwner && (
                <Button variant="brand" icon={Plus} onClick={() => setOpen(true)}>
                  Raise a complaint
                </Button>
              )
            }
          />
        ) : (
          <div className="grid gap-3 p-4 lg:grid-cols-2">
            {filtered.map((c) => (
              <button
                key={c._id}
                type="button"
                onClick={() => setSelected(c)}
                className="rounded-2xl border border-slate-200/80 p-4 text-left transition hover:border-brand-300 hover:shadow-card"
              >
                <div className="flex items-start gap-3">
                  {isOwner ? (
                    <Avatar name={c.member?.name} src={c.member?.avatar} size="md" />
                  ) : (
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                      <MessageSquareWarning className="h-[18px] w-[18px]" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-bold text-ink">{c.subject}</p>
                      <span className={`badge ${PRIORITY_TONE[c.priority] || 'badge-slate'} capitalize`}>
                        {c.priority}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">
                      {isOwner ? `${c.member?.name} · ` : ''}
                      {prettyStatus(c.category)} · {formatDateTime(c.createdAt)}
                    </p>
                  </div>
                  <Badge status={c.status} />
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-slate-500">{c.description}</p>
                <div className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                  <MessageSquare className="h-3.5 w-3.5" /> {c.messages?.length || 0} repl
                  {c.messages?.length === 1 ? 'y' : 'ies'}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Raise a complaint"
        subtitle="The mess owner is notified immediately."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" icon={Send} loading={saving} onClick={submit}>
              Submit complaint
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {CATEGORIES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
            <Select
              label="Priority"
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>
          <Input
            label="Subject"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            placeholder="Short summary of the issue"
          />
          <Textarea
            label="Description"
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            placeholder="What happened? Include details that help the owner act."
            className="min-h-[120px]"
          />
        </div>
      </Modal>

      <Drawer
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected?.subject || 'Complaint'}
        subtitle={
          selected ? `${prettyStatus(selected.category)} · ${formatDateTime(selected.createdAt)}` : ''
        }
        footer={
          selected?.status === 'resolved' || selected?.status === 'closed' ? (
            <p className="text-center text-xs font-semibold text-emerald-600">
              This complaint is {prettyStatus(selected.status).toLowerCase()}
            </p>
          ) : (
            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a reply…"
                className="min-h-[42px] flex-1 resize-none rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-brand-400"
              />
              <Button
                variant="brand"
                icon={Send}
                loading={sending}
                onClick={sendReply}
                disabled={!reply.trim()}
              >
                Send
              </Button>
            </div>
          )
        }
      >
        {selected && (
          <div className="p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge status={selected.status} />
              <span className={`badge ${PRIORITY_TONE[selected.priority]} capitalize`}>
                {selected.priority} priority
              </span>
              {selected.member && (
                <span className="text-[11px] text-slate-400">by {selected.member.name}</span>
              )}
            </div>

            {isOwner && (
              <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="label">Update status</span>
                <div className="grid grid-cols-2 gap-2">
                  {['open', 'in_progress', 'resolved', 'closed'].map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => changeStatus(s)}
                      className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition ${selected.status === s ? 'border-brand-300 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300'}`}
                    >
                      {prettyStatus(s)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-4 rounded-xl bg-slate-50 px-3.5 py-3 text-sm leading-relaxed text-slate-600">
              {selected.description}
            </div>

            <div className="mt-5">
              <h4 className="mb-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                <ShieldAlert className="h-3.5 w-3.5" /> Conversation
              </h4>
              {!selected.messages?.length ? (
                <p className="text-xs text-slate-400">
                  No replies yet. {isOwner ? 'Send the first update.' : 'The owner will respond here.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {selected.messages.map((m, i) => {
                    const mine = m.authorRole === user.role;
                    return (
                      <div key={m._id || i} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${mine ? 'bg-ink text-white' : 'bg-slate-100 text-slate-700'}`}
                        >
                          <p
                            className={`mb-1 text-[9px] font-bold uppercase tracking-wide ${mine ? 'text-white/40' : 'text-slate-400'}`}
                          >
                            {m.authorName} · {formatDateTime(m.createdAt)}
                          </p>
                          {m.message}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
