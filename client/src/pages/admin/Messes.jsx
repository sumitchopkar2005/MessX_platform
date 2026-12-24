import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ExternalLink, PauseCircle, PlayCircle, Trash2 } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { Button, ConfirmDialog, Modal, PageHeader, SearchInput, Tabs, Textarea } from '../../components/ui';
import { cn, formatDate, money } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All messes' },
  { value: 'active', label: 'Active' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'deactivated', label: 'Deactivated' },
];

export default function AdminMesses() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [statusModal, setStatusModal] = useState(null);
  const [reason, setReason] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [saving, setSaving] = useState(false);

  const query = new URLSearchParams({ page, limit: 15, status, search: debouncedSearch }).toString();
  const { data, loading, error, reload } = useApi(`/admin/messes?${query}`);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status]);

  const applyStatus = async () => {
    if (!statusModal) return;
    setSaving(true);
    try {
      await api.patch(`/admin/messes/${statusModal._id}/status`, { status: statusModal.nextStatus, reason });
      toast.success(`Mess marked ${statusModal.nextStatus}`);
      setStatusModal(null);
      setReason('');
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const removeMess = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await api.delete(`/admin/messes/${deleteTarget._id}`);
      toast.success('Mess removed from the platform');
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
        eyebrow="Tenants"
        title="Mess management"
        subtitle="Inspect workspace health, owner status, member counts, dues and subscription coverage."
      />

      <div className="card mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search mess, city, owner, email or phone…"
            className="lg:w-[380px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Mess</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Members</th>
                <th className="px-4 py-3">This month</th>
                <th className="px-4 py-3">Dues</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Created</th>
                <th className="px-4 py-3 text-right">Actions</th>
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
                      title="No messes found"
                      description="Try a different search term or status filter."
                    />
                  </td>
                </tr>
              ) : (
                data.items.map((mess) => (
                  <tr key={mess._id} className="group transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => navigate(`/admin/messes/${mess._id}`)}
                        className="text-left"
                      >
                        <p className="text-sm font-bold text-ink hover:text-brand-600">{mess.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {mess.city || 'No city'} · {mess.contactEmail || mess.owner?.email}
                        </p>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-700">{mess.owner?.name || '—'}</p>
                      <p className="text-[10px] text-slate-400">{mess.owner?.status}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-sm font-bold text-ink">{mess.memberCount}</p>
                      <p className="text-[10px] text-slate-400">{mess.activeMembers} active</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-slate-700">
                      {money(mess.monthCollections)}
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3.5 text-xs font-semibold',
                        mess.dues > 0 ? 'text-rose-600' : 'text-slate-400'
                      )}
                    >
                      {money(mess.dues)}
                    </td>
                    <td className="px-4 py-3.5">
                      {mess.subscription ? (
                        <>
                          <p className="text-xs font-semibold text-slate-700">
                            {mess.subscription.plan?.name}
                          </p>
                          <p className="text-[10px] capitalize text-slate-400">
                            {mess.subscription.status} · {mess.subscription.billingCycle}
                          </p>
                        </>
                      ) : (
                        <span className="text-[11px] text-amber-600">No active plan</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={mess.status} />
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-slate-500">{formatDate(mess.createdAt)}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="icon-btn h-8 w-8"
                          title="Open workspace"
                          onClick={() => navigate(`/admin/messes/${mess._id}`)}
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </button>
                        {mess.status === 'active' ? (
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 text-amber-600 hover:border-amber-200 hover:bg-amber-50"
                            title="Suspend mess"
                            onClick={() => {
                              setReason('');
                              setStatusModal({ ...mess, nextStatus: 'suspended' });
                            }}
                          >
                            <PauseCircle className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="icon-btn h-8 w-8 text-emerald-600 hover:border-emerald-200 hover:bg-emerald-50"
                            title="Activate mess"
                            onClick={() => {
                              setReason('');
                              setStatusModal({ ...mess, nextStatus: 'active' });
                            }}
                          >
                            <PlayCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-btn h-8 w-8 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                          title="Delete mess"
                          onClick={() => setDeleteTarget(mess)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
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

      <Modal
        open={Boolean(statusModal)}
        onClose={() => setStatusModal(null)}
        title={statusModal?.nextStatus === 'active' ? 'Reactivate mess' : 'Suspend mess'}
        subtitle={statusModal?.name}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStatusModal(null)}>
              Cancel
            </Button>
            <Button
              variant={statusModal?.nextStatus === 'active' ? 'brand' : 'danger'}
              loading={saving}
              onClick={applyStatus}
            >
              {statusModal?.nextStatus === 'active' ? 'Restore access' : 'Suspend mess'}
            </Button>
          </>
        }
      >
        <p className="text-sm leading-relaxed text-slate-600">
          {statusModal?.nextStatus === 'active'
            ? 'Owner and member access will be restored immediately. The owner will receive an in-app and email notification.'
            : 'Owner and member access will be blocked with a 503 maintenance response. Existing records and billing history are preserved.'}
        </p>
        <Textarea
          label={statusModal?.nextStatus === 'active' ? 'Note (optional)' : 'Reason for suspension'}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Add context for the owner and audit log…"
          className="mt-4"
        />
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={removeMess}
        title="Delete mess?"
        message={`${deleteTarget?.name || 'This mess'} will be soft-deleted and its owner/member access revoked. Platform history, invoices and subscription records are retained for audit.`}
        confirmLabel="Delete mess"
        loading={saving}
      />
    </div>
  );
}
