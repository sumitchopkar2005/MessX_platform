import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ClipboardCopy, Eye, KeyRound, PauseCircle, PlayCircle, Users } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import {
  Avatar,
  Button,
  Drawer,
  Modal,
  PageHeader,
  SearchInput,
  Select,
  Skeleton,
  Tabs,
  Textarea,
} from '../../components/ui';
import { cn, formatDate, money, relativeTime } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, useDebounced } from './shared';

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'inactive', label: 'Inactive' },
];

function MemberDetail({ memberId, onClose, onStatus, onResetPassword }) {
  const { data, loading, error } = useApi(`/admin/members/${memberId}`);

  return (
    <Drawer
      open
      onClose={onClose}
      title={data?.member?.name || 'Member profile'}
      subtitle={data?.member?.email || 'Loading member details…'}
      footer={
        data?.member ? (
          <div className="space-y-2">
            <div className="flex gap-2">
              {data.member.status === 'active' ? (
                <Button
                  variant="danger"
                  icon={PauseCircle}
                  className="flex-1"
                  onClick={() => onStatus(data.member, 'suspended')}
                >
                  Suspend
                </Button>
              ) : (
                <Button
                  variant="brand"
                  icon={PlayCircle}
                  className="flex-1"
                  onClick={() => onStatus(data.member, 'active')}
                >
                  Activate
                </Button>
              )}
              <Button variant="ghost" icon={KeyRound} onClick={() => onResetPassword(data.member)}>
                Reset password
              </Button>
            </div>
            <p className="text-center text-[10px] text-slate-400">
              Actions are audited and notify the member.
            </p>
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
            <Avatar name={data.member.name} src={data.member.avatar} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-bold text-ink">{data.member.name}</p>
              <p className="truncate text-xs text-slate-500">
                {data.member.memberCode} · {data.member.phone || 'No phone'}
              </p>
              <SbBadge status={data.member.status} className="mt-1.5" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Mess</p>
              <p className="mt-1 text-xs font-bold text-ink">{data.member.mess?.name || '—'}</p>
              <p className="text-[10px] text-slate-400">{data.member.mess?.city}</p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Meal plan</p>
              <p className="mt-1 text-xs font-bold text-ink">{data.member.plan?.name || 'No plan'}</p>
              <p className="text-[10px] text-slate-400">
                {data.member.plan ? `${money(data.member.plan.monthlyFee)}/month` : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Outstanding dues</p>
              <p
                className={cn(
                  'mt-1 text-sm font-extrabold',
                  data.stats.dues > 0 ? 'text-rose-600' : 'text-emerald-600'
                )}
              >
                {money(data.stats.dues)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Paid to mess</p>
              <p className="mt-1 text-sm font-extrabold text-ink">{money(data.stats.paid)}</p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 text-[11px] text-slate-500">
            <div className="flex justify-between py-0.5">
              <span>Joined</span>
              <span className="font-semibold text-slate-700">{formatDate(data.member.createdAt)}</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>Last login</span>
              <span className="font-semibold text-slate-700">
                {data.member.lastLoginAt ? relativeTime(data.member.lastLoginAt) : 'Never'}
              </span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>Meal records</span>
              <span className="font-semibold text-slate-700">{data.stats.mealRecords}</span>
            </div>
            <div className="flex justify-between py-0.5">
              <span>Leaves</span>
              <span className="font-semibold text-slate-700">
                {Object.entries(data.stats.leaveSummary || {})
                  .map(([k, v]) => `${v} ${k}`)
                  .join(' · ') || 'None'}
              </span>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Recent invoices</h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.invoices?.length ? (
                data.invoices.map((invoice) => (
                  <div key={invoice._id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">{invoice.month}</p>
                      <p className="text-[10px] text-slate-400">Due {money(invoice.totalAmount)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-ink">
                        {money(invoice.amountPaid ?? invoice.paidAmount ?? 0)}
                      </p>
                      <SbBadge status={invoice.status} />
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-3 text-xs text-slate-500">No invoices generated.</p>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">Recent payments</h3>
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
              {data.payments?.length ? (
                data.payments.map((payment) => (
                  <div key={payment._id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">
                        {payment.method || 'Payment'}
                      </p>
                      <p className="text-[10px] text-slate-400">{formatDate(payment.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-bold text-ink">{money(payment.amount)}</p>
                      <SbBadge status={payment.status} />
                    </div>
                  </div>
                ))
              ) : (
                <p className="p-3 text-xs text-slate-500">No payments recorded.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </Drawer>
  );
}

export default function AdminMembers() {
  const [searchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search);
  const [status, setStatus] = useState('all');
  const [mess, setMess] = useState(searchParams.get('mess') || '');
  const [dues, setDues] = useState('all');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [statusTarget, setStatusTarget] = useState(null);
  const [reason, setReason] = useState('');
  const [resetTarget, setResetTarget] = useState(null);
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [saving, setSaving] = useState(false);

  const query = new URLSearchParams({
    page,
    limit: 15,
    status,
    search: debouncedSearch,
    dues,
    mess,
  }).toString();
  const { data, loading, error, reload } = useApi(`/admin/members?${query}`);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, status, mess, dues]);

  const messOptions = useMemo(
    () => (data?.messes || []).map((m) => ({ value: m._id, label: `${m.name} · ${m.city || 'No city'}` })),
    [data]
  );

  const applyStatus = async () => {
    if (!statusTarget) return;
    setSaving(true);
    try {
      await api.patch(`/admin/members/${statusTarget.member._id}/status`, {
        status: statusTarget.status,
        reason,
      });
      toast.success(`Member marked ${statusTarget.status}`);
      setStatusTarget(null);
      setReason('');
      setSelectedId(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const resetPassword = async () => {
    if (!resetTarget) return;
    setSaving(true);
    try {
      const { data: result } = await api.post(`/admin/members/${resetTarget._id}/reset-password`, {});
      setTemporaryPassword(result.temporaryPassword);
      toast.success('Temporary password generated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const copyPassword = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      toast.success('Password copied');
    } catch {
      toast.error('Could not copy — select the password manually');
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Tenants"
        title="Member accounts"
        subtitle="A platform-wide directory of mess members, dues exposure and account access."
        actions={
          <div className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-slate-500 shadow-soft">
            <Users className="h-3.5 w-3.5" /> {data?.pagination?.total || 0} members
          </div>
        }
      />

      <div className="card mb-5 space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Search name, email, phone or member code…"
            className="lg:w-[360px]"
          />
          <Tabs tabs={STATUS_TABS} value={status} onChange={setStatus} className="w-fit" />
        </div>
        <div className="flex flex-col gap-2 border-t border-slate-100 pt-3 sm:flex-row">
          <Select value={mess} onChange={(e) => setMess(e.target.value)} className="input-sm sm:w-64">
            <option value="">All messes</option>
            {messOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
          <Select value={dues} onChange={(e) => setDues(e.target.value)} className="input-sm sm:w-44">
            <option value="all">Dues: any</option>
            <option value="yes">With outstanding dues</option>
            <option value="no">No outstanding dues</option>
          </Select>
          <p className="ml-auto self-center text-[11px] text-slate-400">
            Platform-wide member visibility is reserved for SuperAdmins.
          </p>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead className="table-head">
              <tr>
                <th className="px-5 py-3">Member</th>
                <th className="px-4 py-3">Mess</th>
                <th className="px-4 py-3">Meal plan</th>
                <th className="px-4 py-3">Outstanding</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">View</th>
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
                      title="No members found"
                      description="Try changing the mess, dues or search filters."
                    />
                  </td>
                </tr>
              ) : (
                data.items.map((member) => (
                  <tr key={member._id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={() => setSelectedId(member._id)}
                        className="flex items-center gap-2.5 text-left"
                      >
                        <Avatar name={member.name} src={member.avatar} size="sm" />
                        <div>
                          <p className="text-sm font-bold text-ink hover:text-brand-600">{member.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {member.memberCode} · {member.email}
                          </p>
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs font-semibold text-slate-700">{member.mess?.name || '—'}</p>
                      <p className="text-[10px] text-slate-400">{member.mess?.city}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-xs text-slate-600">{member.plan?.name || 'No plan'}</p>
                      <p className="text-[10px] text-slate-400">
                        {member.plan ? `${money(member.plan.monthlyFee)}/mo` : ''}
                      </p>
                    </td>
                    <td
                      className={cn(
                        'px-4 py-3.5 text-xs font-semibold',
                        member.dues > 0 ? 'text-rose-600' : 'text-slate-400'
                      )}
                    >
                      {money(member.dues)}
                    </td>
                    <td className="px-4 py-3.5">
                      <SbBadge status={member.status} />
                    </td>
                    <td className="px-4 py-3.5 text-[11px] text-slate-500">{formatDate(member.createdAt)}</td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        className="icon-btn h-8 w-8"
                        onClick={() => setSelectedId(member._id)}
                        title="View member"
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
        <MemberDetail
          memberId={selectedId}
          onClose={() => setSelectedId(null)}
          onStatus={(member, nextStatus) => {
            setReason('');
            setStatusTarget({ member, status: nextStatus });
          }}
          onResetPassword={(member) => {
            setTemporaryPassword('');
            setResetTarget(member);
          }}
        />
      )}

      <Modal
        open={Boolean(statusTarget)}
        onClose={() => setStatusTarget(null)}
        title={statusTarget?.status === 'active' ? 'Activate member' : 'Suspend member'}
        subtitle={statusTarget?.member?.email}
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
          The member will be notified by in-app notification and email.
        </p>
        <Textarea
          label="Reason / note"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="mt-4"
        />
      </Modal>

      <Modal
        open={Boolean(resetTarget)}
        onClose={() => {
          setResetTarget(null);
          setTemporaryPassword('');
        }}
        title="Reset member password"
        subtitle={resetTarget?.email}
        footer={
          temporaryPassword ? (
            <Button
              variant="brand"
              onClick={() => {
                setResetTarget(null);
                setTemporaryPassword('');
              }}
            >
              Done
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
              <Button variant="brand" icon={KeyRound} loading={saving} onClick={resetPassword}>
                Generate password
              </Button>
            </>
          )
        }
      >
        {temporaryPassword ? (
          <div>
            <p className="text-sm text-slate-600">
              Share this temporary password with the member. They should change it after signing in.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <code className="flex-1 text-sm font-bold tracking-wide text-ink">{temporaryPassword}</code>
              <button type="button" className="icon-btn h-8 w-8" onClick={copyPassword} title="Copy password">
                <ClipboardCopy className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="mt-2 text-[11px] text-amber-600">
              This password will not be shown again after closing.
            </p>
          </div>
        ) : (
          <p className="text-sm text-slate-600">
            A secure temporary password will replace the member's current password immediately. The action is
            recorded in the audit log.
          </p>
        )}
      </Modal>
    </div>
  );
}
