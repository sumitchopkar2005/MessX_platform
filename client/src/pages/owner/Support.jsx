import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, LifeBuoy, MessageSquare, Plus, Send, Ticket } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Button,
  ConfirmDialog,
  Drawer,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  Textarea,
} from '../../components/ui';
import { cn, formatDateTime, relativeTime, ticketRef } from '../../lib/utils';

const emptyForm = { subject: '', description: '', category: 'other', priority: 'medium' };

function TicketConversation({ ticketId, onClose, onChanged }) {
  const { data, loading, error, reload } = useApi(`/support/${ticketId}`);
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);

  const sendReply = async () => {
    if (!reply.trim()) return toast.error('Write a reply first');
    setSending(true);
    try {
      await api.post(`/support/${ticketId}/messages`, { message: reply });
      toast.success('Reply sent to MessX support');
      setReply('');
      await reload();
      onChanged?.();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const closeTicket = async () => {
    setSending(true);
    try {
      await api.patch(`/support/${ticketId}/close`);
      toast.success('Ticket closed');
      setCloseOpen(false);
      await reload();
      onChanged?.();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const ticket = data?.ticket;
  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={ticket?.subject || 'Support ticket'}
        subtitle={
          ticket ? `${ticketRef(ticket)} · ${ticket.status.replace(/_/g, ' ')}` : 'Loading conversation…'
        }
        footer={
          ticket && ticket.status !== 'closed' ? (
            <div>
              <Textarea
                value={reply}
                onChange={(e) => setReply(e.target.value)}
                placeholder="Write a reply to MessX support…"
                className="min-h-[80px]"
              />
              <div className="mt-2 flex gap-2">
                <Button variant="brand" icon={Send} className="flex-1" loading={sending} onClick={sendReply}>
                  Send reply
                </Button>
                <Button variant="ghost" onClick={() => setCloseOpen(true)}>
                  Close ticket
                </Button>
              </div>
            </div>
          ) : ticket ? (
            <p className="text-center text-xs text-slate-400">
              This ticket is closed. Create a new ticket for further help.
            </p>
          ) : null
        }
      >
        {loading && !data ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="p-5 text-sm text-rose-600">{error}</p>
        ) : (
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="badge badge-brand">{ticket.category}</span>
              <span
                className={cn(
                  'badge',
                  `badge-${ticket.priority === 'urgent' || ticket.priority === 'high' ? 'red' : ticket.priority === 'medium' ? 'amber' : 'slate'}`
                )}
              >
                {ticket.priority} priority
              </span>
              <span className="text-[10px] text-slate-400">{formatDateTime(ticket.createdAt)}</span>
            </div>
            {ticket.assignedTo && (
              <p className="text-[11px] text-slate-500">
                Handled by <span className="font-semibold text-ink">{ticket.assignedTo.name}</span>
              </p>
            )}
            {ticket.resolutionNote && (
              <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">
                <span className="font-bold">Resolution:</span> {ticket.resolutionNote}
              </div>
            )}
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Conversation</h3>
              <div className="space-y-3">
                {ticket.messages?.map((message, index) => (
                  <div
                    key={index}
                    className={cn(
                      'rounded-xl p-3.5',
                      message.authorRole === 'superadmin' ? 'mr-5 bg-brand-50/70' : 'ml-5 bg-slate-50'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-ink">
                        {message.authorName ||
                          (message.authorRole === 'superadmin' ? 'MessX Support' : 'You')}
                      </p>
                      <span className="text-[9px] text-slate-400">
                        {relativeTime(message.at || message.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                      {message.message}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
      <ConfirmDialog
        open={closeOpen}
        onClose={() => setCloseOpen(false)}
        onConfirm={closeTicket}
        title="Close this ticket?"
        message="MessX support will stop handling this ticket. You can open a new ticket if you need more help."
        confirmLabel="Close ticket"
        loading={sending}
      />
    </>
  );
}

export default function OwnerSupport() {
  const { data, loading, error, reload } = useApi('/support');
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    if (!createOpen) setForm(emptyForm);
  }, [createOpen]);

  const submit = async () => {
    if (!form.subject.trim() || !form.description.trim())
      return toast.error('Subject and description are required');
    setSaving(true);
    try {
      await api.post('/support', form);
      toast.success('Ticket submitted to MessX support');
      setCreateOpen(false);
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
        eyebrow="Help centre"
        title="MessX support"
        subtitle="Get help with billing, your account, technical issues or product questions."
        actions={
          <Button variant="brand" icon={Plus} onClick={() => setCreateOpen(true)}>
            New ticket
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Open conversations"
          value={data?.summary?.open || 0}
          hint="Being handled by support"
          icon={LifeBuoy}
          tone="brand"
        />
        <StatCard
          label="Resolved"
          value={data?.summary?.resolved || 0}
          hint="Completed tickets"
          icon={CheckCircle2}
          tone="green"
        />
        <StatCard
          label="All tickets"
          value={data?.summary?.total || 0}
          hint="Your support history"
          icon={Ticket}
          tone="ink"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="section-title">Your tickets</h2>
          <p className="text-xs text-slate-500">Replies from MessX support appear in the conversation.</p>
        </div>
        {loading && !data ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-16 w-full" />
            ))}
          </div>
        ) : error ? (
          <p className="p-5 text-sm text-rose-600">{error}</p>
        ) : !data?.items?.length ? (
          <EmptyState
            icon={LifeBuoy}
            title="No support tickets yet"
            description="Open a ticket and the MessX team will help you out."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {data.items.map((ticket) => (
              <button
                key={ticket._id}
                type="button"
                onClick={() => setSelectedId(ticket._id)}
                className="flex w-full items-start gap-3 px-5 py-4 text-left transition hover:bg-slate-50"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <MessageSquare className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-ink">{ticket.subject}</p>
                    <span
                      className={cn(
                        'badge',
                        `badge-${ticket.status === 'resolved' || ticket.status === 'closed' ? 'green' : ticket.status === 'waiting' ? 'amber' : 'brand'}`
                      )}
                    >
                      {ticket.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-500">{ticket.description}</p>
                  <p className="mt-1 text-[10px] text-slate-400">
                    {ticketRef(ticket)} · {ticket.category} ·{' '}
                    {ticket.lastReplyAt
                      ? `last update ${relativeTime(ticket.lastReplyAt)}`
                      : relativeTime(ticket.createdAt)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Open a support ticket"
        subtitle="Tell us what you need help with."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={submit}>
              Submit ticket
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="label">Category</p>
              <Select
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              >
                {['billing', 'technical', 'account', 'feature', 'other'].map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <p className="label">Priority</p>
              <Select
                value={form.priority}
                onChange={(e) => setForm((f) => ({ ...f, priority: e.target.value }))}
              >
                {['low', 'medium', 'high', 'urgent'].map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <Input
            label="Subject"
            value={form.subject}
            onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
            placeholder="Brief summary of the issue"
          />
          <Textarea
            label="Describe the issue"
            value={form.description}
            onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            placeholder="What happened, what you expected, and anything you already tried…"
          />
        </div>
      </Modal>

      {selectedId && (
        <TicketConversation ticketId={selectedId} onClose={() => setSelectedId(null)} onChanged={reload} />
      )}
    </div>
  );
}
