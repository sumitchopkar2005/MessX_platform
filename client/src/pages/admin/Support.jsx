import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Eye, LifeBuoy, MessageSquare, Send, UserCheck } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Avatar,
  Button,
  Drawer,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
  StatCard,
  Tabs,
  Textarea,
} from '../../components/ui';
import { cn, formatDateTime, relativeTime, ticketRef } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'waiting', label: 'Waiting' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
];

const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const STATUSES = ['open', 'in_progress', 'waiting', 'resolved', 'closed'];

function TicketDetail({ ticketId, onClose, onChanged }) {
  const { data, loading, error, reload } = useApi(`/admin/support/${ticketId}`);
  const [form, setForm] = useState({
    status: 'open',
    priority: 'medium',
    assignedTo: '',
    resolutionNote: '',
  });
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data?.ticket) return;
    setForm({
      status: data.ticket.status,
      priority: data.ticket.priority,
      assignedTo: data.ticket.assignedTo?._id || '',
      resolutionNote: data.ticket.resolutionNote || '',
    });
  }, [data]);

  const saveTicket = async () => {
    setSaving(true);
    try {
      await api.patch(`/admin/support/${ticketId}`, {
        status: form.status,
        priority: form.priority,
        assignedTo: form.assignedTo || null,
        resolutionNote: form.resolutionNote,
      });
      toast.success('Ticket updated');
      await reload();
      onChanged?.();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const sendReply = async () => {
    if (!reply.trim()) return toast.error('Write a reply first');
    setSaving(true);
    try {
      await api.post(`/admin/support/${ticketId}/messages`, { message: reply });
      toast.success('Reply sent to owner');
      setReply('');
      await reload();
      onChanged?.();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const ticket = data?.ticket;
  return (
    <Drawer
      open
      onClose={onClose}
      title={ticket?.subject || 'Support ticket'}
      subtitle={ticket ? `${ticketRef(ticket)} · ${ticket.owner?.name}` : 'Loading conversation…'}
      footer={
        ticket ? (
          <div>
            <Textarea
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Reply to the owner…"
              className="min-h-[74px]"
            />
            <Button variant="brand" icon={Send} className="mt-2 w-full" loading={saving} onClick={sendReply}>
              Send reply
            </Button>
          </div>
        ) : null
      }
    >
      {loading && !data ? (
        <div className="space-y-3 p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="p-5 text-sm text-rose-600">{error}</p>
      ) : (
        <div className="space-y-5 p-5">
          <div className="flex flex-wrap items-center gap-2">
            <SbBadge status={ticket.status} />
            <SbBadge status={ticket.priority} />
            {ticket.mess && (
              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-500">
                {ticket.mess.name}
              </span>
            )}
            <span className="text-[10px] text-slate-400">{formatDateTime(ticket.createdAt)}</span>
          </div>

          <div className="rounded-xl bg-slate-50 p-4">
            <p className="mb-2 flex items-center gap-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              <MessageSquare className="h-3 w-3" /> Request
            </p>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{ticket.description}</p>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5">
            <p className="mb-3 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-400">
              <UserCheck className="h-3 w-3" /> Ticket management
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="label">Status</p>
                <Select
                  value={form.status}
                  onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {status.replace(/_/g, ' ')}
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
                  {PRIORITIES.map((priority) => (
                    <option key={priority} value={priority}>
                      {priority}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="mt-2">
              <p className="label">Assigned agent</p>
              <Select
                value={form.assignedTo}
                onChange={(e) => setForm((f) => ({ ...f, assignedTo: e.target.value }))}
              >
                <option value="">Unassigned</option>
                {(data.agents || []).map((agent) => (
                  <option key={agent._id} value={agent._id}>
                    {agent.name}
                  </option>
                ))}
              </Select>
            </div>
            {['resolved', 'closed'].includes(form.status) && (
              <Textarea
                label="Resolution note"
                value={form.resolutionNote}
                onChange={(e) => setForm((f) => ({ ...f, resolutionNote: e.target.value }))}
                className="mt-2"
              />
            )}
            <Button variant="brand" className="mt-2 w-full" loading={saving} onClick={saveTicket}>
              Save ticket changes
            </Button>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Conversation</h3>
            <div className="space-y-3">
              {ticket.messages?.length ? (
                ticket.messages.map((message, index) => (
                  <div
                    key={index}
                    className={cn(
                      'rounded-xl p-3',
                      message.authorRole === 'superadmin' ? 'ml-4 bg-brand-50/70' : 'mr-4 bg-slate-50'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-bold text-ink">{message.authorName || 'Support'}</p>
                      <span className="text-[9px] text-slate-400">
                        {relativeTime(message.at || message.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-600">
                      {message.message}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">No replies yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5">
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-slate-400">Owner</p>
            <div className="flex items-center gap-2.5">
              <Avatar name={ticket.owner?.name} src={ticket.owner?.avatar} size="sm" />
              <div>
                <p className="text-xs font-bold text-ink">{ticket.owner?.name}</p>
                <p className="text-[10px] text-slate-400">
                  {ticket.owner?.email} · {ticket.owner?.phone}
                </p>
              </div>
            </div>
            {data.ownerTickets?.length > 1 && (
              <div className="mt-3 border-t border-slate-100 pt-2">
                <p className="mb-1.5 text-[10px] font-semibold text-slate-400">Other owner tickets</p>
                {data.ownerTickets
                  .filter((t) => t._id !== ticket._id)
                  .slice(0, 4)
                  .map((t) => (
                    <div key={t._id} className="flex items-center justify-between py-1">
                      <p className="max-w-[190px] truncate text-[10px] text-slate-600">{t.subject}</p>
                      <SbBadge status={t.status} />
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}
    </Drawer>
  );
}

export default function AdminSupport() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [assignedTo, setAssignedTo] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);

  const query = new URLSearchParams({
    page,
    limit: 15,
    status,
    priority,
    assignedTo,
    search: debouncedSearch,
  }).toString();
  const { data, loading, error, reload } = useApi(`/admin/support?${query}`);
  const { data: agentData } = useApi('/admin/support/agents');

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, priority, assignedTo]);

  const summary = useMemo(() => data?.summary || {}, [data]);

  return (
    <div>
      <PageHeader
        eyebrow="Engagement"
        title="Support desk"
        subtitle="Owner requests, response SLAs, assignment and resolution across the platform."
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open"
          value={summary.open || 0}
          hint={`${data?.unassigned || 0} unassigned queue`}
          icon={LifeBuoy}
          tone="brand"
        />
        <StatCard
          label="In progress"
          value={summary.in_progress || 0}
          hint="Being worked by an agent"
          icon={UserCheck}
          tone="teal"
        />
        <StatCard
          label="Waiting"
          value={summary.waiting || 0}
          hint="Waiting on the owner"
          icon={MessageSquare}
          tone="amber"
        />
        <StatCard
          label="Resolved"
          value={(summary.resolved || 0) + (summary.closed || 0)}
          hint="Completed conversations"
          icon={Eye}
          tone="green"
        />
      </div>

      <div className="card mb-5 space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search subject, message or owner…"
            className="lg:w-[340px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row">
          <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="input-sm sm:w-44">
            <option value="all">All priorities</option>
            {PRIORITIES.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </Select>
          <Select
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
            className="input-sm sm:w-52"
          >
            <option value="all">Any assignee</option>
            <option value="unassigned">Unassigned only</option>
            {(agentData?.agents || []).map((agent) => (
              <option key={agent._id} value={agent._id}>
                {agent.name}
              </option>
            ))}
          </Select>
          <p className="ml-auto self-center text-[11px] text-slate-400">
            Replies notify the owner in-app and by email.
          </p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Ticket</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Priority</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Assigned</th>
                <th className="px-4 py-3">Last reply</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Open</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr>
                  <td colSpan="8">
                    <LoadingRows rows={6} cols={6} />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="8" className="px-5 py-12 text-center text-sm text-rose-600">
                    {error}
                  </td>
                </tr>
              ) : !data?.items?.length ? (
                <tr>
                  <td colSpan="8">
                    <NoRows title="Support queue is clear" description="No tickets match these filters." />
                  </td>
                </tr>
              ) : (
                data.items.map((ticket) => (
                  <tr
                    key={ticket._id}
                    className="cursor-pointer transition hover:bg-slate-50/70"
                    onClick={() => setSelectedId(ticket._id)}
                  >
                    <td className="px-5 py-3.5">
                      <p className="max-w-[280px] truncate text-sm font-bold text-ink">{ticket.subject}</p>
                      <p className="text-[10px] text-slate-400">
                        {ticketRef(ticket)} · {ticket.mess?.name || 'No mess'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-700">{ticket.owner?.name}</p>
                      <p className="text-[10px] text-slate-400">{ticket.owner?.email}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={ticket.priority} />
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={ticket.status} />
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-slate-600">
                      {ticket.assignedTo?.name || <span className="text-amber-600">Unassigned</span>}
                    </td>
                    <td className="px-4 py-3.5 text-[10px] text-slate-400">
                      {ticket.lastReplyAt ? relativeTime(ticket.lastReplyAt) : 'No replies'}
                    </td>
                    <td className="px-4 py-3.5 text-[10px] text-slate-400">
                      {formatDateTime(ticket.createdAt)}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        className="icon-btn h-8 w-8"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedId(ticket._id);
                        }}
                        title="Open ticket"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager pagination={data?.pagination} onPage={setPage} />
      </div>

      {selectedId && (
        <TicketDetail ticketId={selectedId} onClose={() => setSelectedId(null)} onChanged={reload} />
      )}
    </div>
  );
}
