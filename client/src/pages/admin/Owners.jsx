import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Eye, PauseCircle, PlayCircle } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Avatar,
  Button,
  Drawer,
  Modal,
  PageHeader,
  SearchInput,
  Skeleton,
  Tabs,
  Textarea,
} from '../../components/ui';
import { cn, formatDate, money, relativeTime, ticketRef } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'inactive', label: 'Inactive' },
];

function OwnerDetail({ ownerId, onClose, onStatus }) {
  const navigate = useNavigate();
  const { data, loading, error } = useApi(`/admin/owners/${ownerId}`);

  return (
    <Drawer
      open
      onClose={onClose}
      title={data?.owner?.name || 'Owner profile'}
      subtitle={data?.owner?.email || 'Loading owner details…'}
      footer={
        data?.owner ? (
          <div className="flex gap-2">
            {data.owner.status === 'active' ? (
              <Button
                variant="danger"
                icon={PauseCircle}
                className="flex-1"
                onClick={() => onStatus(data.owner, 'suspended')}
              >
                Suspend owner
              </Button>
            ) : (
              <Button
                variant="brand"
                icon={PlayCircle}
                className="flex-1"
                onClick={() => onStatus(data.owner, 'active')}
              >
                Activate owner
              </Button>
            )}
            <Button variant="ghost" onClick={() => navigate('/admin/support')}>
              Support
            </Button>
          </div>
        ) : null
      }
    >
      {loading && !data ? (
        <div className="space-y-4 p-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      ) : error ? (
        <p className="p-5 text-sm text-rose-600">{error}</p>
      ) : (
        <div className="space-y-5 p-5">
          <div className="flex items-center gap-3">
            <Avatar name={data.owner.name} src={data.owner.avatar} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-bold text-ink">{data.owner.name}</p>
              <p className="truncate text-xs text-slate-500">{data.owner.phone || 'No phone'}</p>
              <SbBadge status={data.owner.status} className="mt-1.5" />
            </div>
          </div>

          {data.owner.suspendedReason && (
            <div className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700">
              Status note: {data.owner.suspendedReason}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            {[
              ['Messes', data.stats.messCount],
              ['Members', data.stats.memberCount],
              ['Platform paid', money(data.stats.platformPaid)],
              ['Mess dues', money(data.stats.totalDues)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-200 p-3">
                <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p>
                <p className="mt-1 text-sm font-extrabold text-ink">{value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 text-[11px] text-slate-500">
            <div className="flex justify-between py-0.5">
              <span>Joined</span>
              <span className="font-semibold text-slate-700">{formatDate(data.owner.createdAt)}</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>Last login</span>
              <span className="font-semibold text-slate-700">
                {data.owner.lastLoginAt ? relativeTime(data.owner.lastLoginAt) : 'Never'}
              </span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>Collections</span>
              <span className="font-semibold text-slate-700">{money(data.stats.messCollections)}</span>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Workspaces</h3>
              <button
                type="button"
                className="text-[11px] font-semibold text-brand-600"
                onClick={() => navigate('/admin/messes')}
              >
                All messes
              </button>
            </div>
            <div className="space-y-2">
              {data.messes.length ? (
                data.messes.map((mess) => (
                  <button
                    key={mess._id}
                    type="button"
                    onClick={() => navigate(`/admin/messes/${mess._id}`)}
                    className="flex w-full items-center justify-between rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-300"
                  >
                    <div>
                      <p className="text-xs font-bold text-ink">{mess.name}</p>
                      <p className="text-[10px] text-slate-400">
                        {mess.city} · {mess.memberCount} members
                      </p>
                    </div>
                    <SbBadge status={mess.status} />
                  </button>
                ))
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">
                  No active mess workspaces.
                </p>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Platform subscription
            </h3>
            {data.subscriptions[0] ? (
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-ink">{data.subscriptions[0].plan?.name}</p>
                    <p className="text-[10px] capitalize text-slate-400">
                      {data.subscriptions[0].billingCycle} · {data.subscriptions[0].status}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-ink">{money(data.subscriptions[0].price)}</p>
                </div>
                <p className="mt-2 text-[10px] text-slate-500">
                  Renews {formatDate(data.subscriptions[0].currentPeriodEnd)}
                </p>
              </div>
            ) : (
              <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">No subscription yet.</p>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Support tickets</h3>
            <div className="space-y-2">
              {data.supportTickets?.length ? (
                data.supportTickets.slice(0, 4).map((ticket) => (
                  <div key={ticket._id} className="rounded-xl border border-slate-200 p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 text-xs font-semibold text-ink">{ticket.subject}</p>
                      <SbBadge status={ticket.status} />
                    </div>
                    <p className="mt-1 text-[10px] text-slate-400">
                      {ticketRef(ticket)} · {relativeTime(ticket.createdAt)}
                    </p>
                  </div>
                ))
              ) : (
                <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-500">No support tickets.</p>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">
              Recent platform payments
            </h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.platformPayments?.length ? (
                data.platformPayments.slice(0, 5).map((payment) => (
                  <div key={payment._id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">{payment.invoiceNumber}</p>
                      <p className="text-[10px] text-slate-400">
                        {formatDate(payment.paidAt || payment.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-ink">{money(payment.amount)}</p>
                      <SbBadge status={payment.status} />
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-3 text-xs text-slate-500">No platform payments yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}

export default function AdminOwners() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [statusTarget, setStatusTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const selectedId = searchParams.get('owner');

  const query = new URLSearchParams({ page, limit: 15, status, search: debouncedSearch }).toString();
  const { data, loading, error, reload } = useApi(`/admin/owners?${query}`);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const summary = useMemo(() => data?.summary || {}, [data]);

  const closeDrawer = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('owner');
    setSearchParams(next, { replace: true });
  };

  const openDrawer = (id) => {
    const next = new URLSearchParams(searchParams);
    next.set('owner', id);
    setSearchParams(next);
  };

  const applyStatus = async () => {
    if (!statusTarget) return;
    setSaving(true);
    try {
      await api.patch(`/admin/owners/${statusTarget.owner._id}/status`, {
        status: statusTarget.status,
        reason,
      });
      toast.success(`${statusTarget.owner.name} is now ${statusTarget.status}`);
      setStatusTarget(null);
      setReason('');
      closeDrawer();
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
        eyebrow="Tenants"
        title="Owner accounts"
        subtitle="Manage platform access, review tenant performance and enforce account status."
        actions={
          <div className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-500 shadow-soft">
            {summary.active || 0} active of {data?.pagination?.total || 0} owners
          </div>
        }
      />

      <div className="card mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search owner name, email or phone…"
            className="lg:w-[360px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Owner</th>
                <th className="px-4 py-3">Workspaces</th>
                <th className="px-4 py-3">Members</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Platform paid</th>
                <th className="px-4 py-3">Mess dues</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading && !data ? (
                <tr>
                  <td colSpan="9">
                    <LoadingRows rows={6} cols={6} />
                  </td>
                </tr>
              ) : error ? (
                <tr>
                  <td colSpan="9" className="px-5 py-12 text-center text-sm text-rose-600">
                    {error}
                  </td>
                </tr>
              ) : !data?.items?.length ? (
                <tr>
                  <td colSpan="9">
                    <NoRows
                      title="No owners found"
                      description="Try a different search term or status filter."
                    />
                  </td>
                </tr>
              ) : (
                data.items.map((owner) => (
                  <tr key={owner._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => openDrawer(owner._id)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <Avatar name={owner.name} src={owner.avatar} size="sm" />
                        <div>
                          <p className="text-sm font-bold text-ink hover:text-brand-600">{owner.name}</p>
                          <p className="text-[11px] text-slate-500">{owner.email}</p>
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-700">
                        {owner.messCount} mess{owner.messCount === 1 ? '' : 'es'}
                      </p>
                      <p className="max-w-[160px] truncate text-[10px] text-slate-400">
                        {owner.messes.map((m) => m.name).join(', ') || '—'}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-ink">{owner.memberCount}</td>
                    <td className="px-4 py-3.5">
                      {owner.subscription ? (
                        <>
                          <p className="text-xs font-semibold text-slate-700">
                            {owner.subscription.plan?.name}
                          </p>
                          <SbBadge status={owner.subscription.status} />
                        </>
                      ) : (
                        <span className="text-[11px] text-slate-400">No plan</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-emerald-700">
                      {money(owner.platformPaid)}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3.5 text-xs font-semibold',
                        owner.totalDues > 0 ? 'text-rose-600' : 'text-slate-400'
                      )}
                    >
                      {money(owner.totalDues)}
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={owner.status} />
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-slate-500">{formatDate(owner.createdAt)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        className="icon-btn h-8 w-8"
                        onClick={() => openDrawer(owner._id)}
                        title="View owner"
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
        <OwnerDetail
          ownerId={selectedId}
          onClose={closeDrawer}
          onStatus={(owner, nextStatus) => {
            setReason('');
            setStatusTarget({ owner, status: nextStatus });
          }}
        />
      )}

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.status === 'active' ? 'Activate owner' : 'Suspend owner'}
        subtitle={statusTarget?.owner?.email}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStatusTarget(null)}>
              Cancel
            </Button>
            <Button
              variant={statusTarget?.status === 'active' ? 'brand' : 'danger'}
              loading={saving}
              onClick={applyStatus}
            >
              Confirm {statusTarget?.status === 'active' ? 'activation' : 'suspension'}
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {statusTarget?.status === 'active'
            ? 'The owner will regain access to their dashboard and all mess workspaces.'
            : 'The owner will be blocked from the platform. Mess member access is governed separately by mess status.'}
        </p>
        <Textarea
          label="Reason / note"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-4"
        />
      </Modal>
    </div>
  );
}
