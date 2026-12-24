import { useState } from 'react';
import toast from 'react-hot-toast';
import { Megaphone, Pencil, Pin, Plus, Send, Trash2 } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { formatDateTime } from '../../lib/utils';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  StatCard,
  Textarea,
  Toggle,
} from '../../components/ui';

const EMPTY = { title: '', body: '', priority: 'normal', pinned: false };

export default function Announcements() {
  const { data, loading, reload } = useApi('/announcements');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  const announcements = data?.announcements || [];

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setError('');
    setOpen(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({ title: item.title, body: item.body, priority: item.priority, pinned: item.pinned });
    setError('');
    setOpen(true);
  };

  const submit = async () => {
    if (!form.title.trim() || !form.body.trim()) return setError('Title and message are required');
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await api.put(`/announcements/${editing._id}`, form);
        toast.success('Announcement updated');
      } else {
        const { data: res } = await api.post('/announcements', form);
        toast.success(`Announcement sent to ${res.notified || 0} member(s)`);
      }
      setOpen(false);
      reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not save announcement'));
    } finally {
      setSaving(false);
    }
  };

  const togglePin = async (item) => {
    try {
      await api.put(`/announcements/${item._id}`, { pinned: !item.pinned });
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await api.delete(`/announcements/${confirm._id}`);
      toast.success('Announcement deleted');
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
        eyebrow="Community"
        title="Announcements"
        subtitle="Broadcast mess updates to every active member via app, push and email."
        actions={
          <Button variant="brand" icon={Plus} onClick={openAdd}>
            New announcement
          </Button>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Announcements" value={announcements.length} icon={Megaphone} tone="ink" />
        <StatCard
          label="Pinned"
          value={announcements.filter((a) => a.pinned).length}
          icon={Pin}
          tone="brand"
        />
        <StatCard
          label="Urgent"
          value={announcements.filter((a) => a.priority === 'urgent').length}
          icon={Megaphone}
          tone="red"
        />
      </div>

      <div className="card overflow-hidden">
        {loading && !data ? (
          <div className="space-y-3 p-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
        ) : !announcements.length ? (
          <EmptyState
            icon={Megaphone}
            title="No announcements yet"
            description="Share a menu change, holiday notice or payment reminder with everyone at once."
            action={
              <Button variant="brand" icon={Plus} onClick={openAdd}>
                Create announcement
              </Button>
            }
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.map((a) => (
              <div key={a._id} className="group p-4 sm:px-5">
                <div className="flex items-start gap-3">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${a.priority === 'urgent' ? 'bg-rose-50 text-rose-500' : 'bg-brand-50 text-brand-600'}`}
                  >
                    <Megaphone className="h-[18px] w-[18px]" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-ink">{a.title}</h3>
                      {a.pinned && (
                        <span className="badge-brand">
                          <Pin className="h-2.5 w-2.5" /> Pinned
                        </span>
                      )}
                      {a.priority === 'urgent' && <span className="badge-red">Urgent</span>}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-600">
                      {a.body}
                    </p>
                    <p className="mt-2 text-[10px] uppercase tracking-wide text-slate-400">
                      {formatDateTime(a.createdAt)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 sm:flex-row">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => togglePin(a)}
                      title={a.pinned ? 'Unpin' : 'Pin'}
                    >
                      <Pin className={`h-3.5 w-3.5 ${a.pinned ? 'text-brand-500' : ''}`} />
                    </button>
                    <button type="button" className="icon-btn" onClick={() => openEdit(a)} title="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn text-rose-500"
                      onClick={() => setConfirm(a)}
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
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
        title={editing ? 'Edit announcement' : 'New announcement'}
        subtitle={
          editing
            ? 'Changes are saved without a new broadcast.'
            : 'Active members are notified on app, push and email.'
        }
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" icon={Send} loading={saving} onClick={submit}>
              {editing ? 'Save changes' : 'Send announcement'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Holiday dinner timing"
          />
          <Textarea
            label="Message"
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
            placeholder="Write the announcement…"
            className="min-h-[130px]"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="label">Priority</span>
              <select
                className="input"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="normal">Normal</option>
                <option value="urgent">Urgent</option>
              </select>
            </label>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3">
              <Toggle
                label="Pin to top"
                description="Members see it first."
                checked={form.pinned}
                onChange={(v) => setForm({ ...form, pinned: v })}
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
        title="Delete announcement?"
        message={`“${confirm?.title}” will be removed. Members who already received it keep their notification.`}
        confirmLabel="Delete announcement"
      />
    </div>
  );
}
