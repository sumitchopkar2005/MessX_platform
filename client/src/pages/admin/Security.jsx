import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { Activity, AlertTriangle, Eye, KeyRound, Play, ShieldAlert, ShieldCheck } from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { Button, Input, Modal, PageHeader, SearchInput, Select, StatCard, Tabs } from '../../components/ui';
import { cn, formatDateTime, relativeTime } from '../../lib/utils';
import { LoadingRows, NoRows, Pager, SbBadge, humanizeAction, useDebounced } from './shared';

const SECTIONS = [
  { value: 'audit', label: 'Audit log' },
  { value: 'logins', label: 'Login history' },
  { value: 'threats', label: 'Threat signals' },
];

const LOGIN_TABS = [
  { value: 'all', label: 'All' },
  { value: 'success', label: 'Successful' },
  { value: 'failed', label: 'Failed' },
];

export default function AdminSecurity() {
  const [section, setSection] = useState('audit');

  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebounced(auditSearch);
  const [auditAction, setAuditAction] = useState('all');
  const [auditFrom, setAuditFrom] = useState('');
  const [auditTo, setAuditTo] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [auditDetail, setAuditDetail] = useState(null);

  const [loginSearch, setLoginSearch] = useState('');
  const debouncedLoginSearch = useDebounced(loginSearch);
  const [loginResult, setLoginResult] = useState('all');
  const [loginRole, setLoginRole] = useState('all');
  const [loginPage, setLoginPage] = useState(1);

  const [running, setRunning] = useState(false);

  const auditQuery = new URLSearchParams({
    page: auditPage,
    limit: 20,
    search: debouncedAuditSearch,
    action: auditAction,
    from: auditFrom,
    to: auditTo,
  }).toString();
  const loginQuery = new URLSearchParams({
    page: loginPage,
    limit: 20,
    search: debouncedLoginSearch,
    result: loginResult,
    role: loginRole,
  }).toString();

  const audit = useApi(`/admin/audit-logs?${auditQuery}`);
  const logins = useApi(`/admin/login-history?${loginQuery}`);
  const security = useApi('/admin/security');
  const { reload: reloadAudit } = audit;

  useEffect(() => {
    setAuditPage(1);
  }, [debouncedAuditSearch, auditAction, auditFrom, auditTo]);
  useEffect(() => {
    setLoginPage(1);
  }, [debouncedLoginSearch, loginResult, loginRole]);

  const summary = security.data?.summary || {};
  const actionOptions = useMemo(() => audit.data?.actions || [], [audit.data]);

  const runJobs = async () => {
    setRunning(true);
    try {
      const { data: result } = await api.post('/admin/jobs/run');
      toast.success(
        `Jobs complete · ${result.summary?.expired || 0} expired, ${result.summary?.reminders || 0} reminders`
      );
      await reloadAudit();
      await security.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Governance"
        title="Audit & security"
        subtitle="Every privileged action, authentication attempt and risk signal in one operational view."
        actions={
          <Button variant="ghost" icon={Play} loading={running} onClick={runJobs}>
            Run platform jobs
          </Button>
        }
      />

      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Logins last 24h"
          value={summary.last24Total || 0}
          hint={`${summary.last24Failed || 0} failed attempts`}
          icon={KeyRound}
          tone="brand"
        />
        <StatCard
          label="Failed last 7 days"
          value={summary.last7Failed || 0}
          hint={`${summary.last7Total || 0} total attempts`}
          icon={ShieldAlert}
          tone={summary.last7Failed > 5 ? 'red' : 'amber'}
        />
        <StatCard
          label="Suspicious emails"
          value={security.data?.suspiciousEmails?.length || 0}
          hint="3+ failures in 7 days"
          icon={AlertTriangle}
          tone="amber"
        />
        <StatCard
          label="Suspicious IPs"
          value={security.data?.suspiciousIps?.length || 0}
          hint="5+ failures in 7 days"
          icon={Activity}
          tone="ink"
        />
      </div>

      <Tabs tabs={SECTIONS} value={section} onChange={setSection} className="mb-5 w-fit" />

      {section === 'audit' && (
        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
              <SearchInput
                value={auditSearch}
                onChange={setAuditSearch}
                placeholder="Search actor, action, path or target…"
                className="xl:w-[330px]"
              />
              <Select
                value={auditAction}
                onChange={(e) => setAuditAction(e.target.value)}
                className="input-sm xl:w-52"
              >
                <option value="all">All actions</option>
                {actionOptions.map((option) => (
                  <option key={option.action} value={option.action}>
                    {humanizeAction(option.action)} ({option.count})
                  </option>
                ))}
              </Select>
              <div className="flex items-center gap-2">
                <Input
                  type="date"
                  value={auditFrom}
                  onChange={(e) => setAuditFrom(e.target.value)}
                  className="input-sm w-36"
                  aria-label="From date"
                />
                <span className="text-[10px] text-slate-400">to</span>
                <Input
                  type="date"
                  value={auditTo}
                  onChange={(e) => setAuditTo(e.target.value)}
                  className="input-sm w-36"
                  aria-label="To date"
                />
              </div>
              {(auditFrom || auditTo) && (
                <button
                  type="button"
                  className="text-[11px] font-semibold text-brand-600"
                  onClick={() => {
                    setAuditFrom('');
                    setAuditTo('');
                  }}
                >
                  Clear dates
                </button>
              )}
            </div>
          </div>
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px]">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-3">When</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Request</th>
                    <th className="px-4 py-3">Target</th>
                    <th className="px-4 py-3">IP</th>
                    <th className="px-4 py-3 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {audit.loading && !audit.data ? (
                    <tr>
                      <td colSpan="7">
                        <LoadingRows rows={7} cols={6} />
                      </td>
                    </tr>
                  ) : audit.error ? (
                    <tr>
                      <td colSpan="7" className="px-5 py-12 text-center text-sm text-rose-600">
                        {audit.error}
                      </td>
                    </tr>
                  ) : !audit.data?.items?.length ? (
                    <tr>
                      <td colSpan="7">
                        <NoRows
                          title="No audit events"
                          description="Administrative actions will appear here."
                        />
                      </td>
                    </tr>
                  ) : (
                    audit.data.items.map((entry) => (
                      <tr key={entry._id} className="transition hover:bg-slate-50/70">
                        <td className="px-5 py-3.5">
                          <p className="text-[11px] font-semibold text-slate-700">
                            {formatDateTime(entry.createdAt)}
                          </p>
                          <p className="text-[10px] text-slate-400">{relativeTime(entry.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-semibold text-slate-700">
                            {entry.actorName || 'System'}
                          </p>
                          <p className="text-[10px] text-slate-400">{entry.actorEmail}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-[11px] font-semibold text-ink">
                            {humanizeAction(entry.action)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold text-slate-500">
                            {entry.method}
                          </span>{' '}
                          <span className="text-[10px] text-slate-400">{entry.path}</span>
                        </td>
                        <td className="px-4 py-3.5 text-[10px] text-slate-400">
                          {entry.targetType || '—'}
                          <br />
                          <span className="font-mono">
                            {entry.targetId ? String(entry.targetId).slice(-8) : ''}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-[10px] text-slate-400">
                          {entry.ip || '—'}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            className="icon-btn h-8 w-8"
                            onClick={() => setAuditDetail(entry)}
                            title="View audit details"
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
            <Pager pagination={audit.data?.pagination} onPage={setAuditPage} />
          </div>
        </div>
      )}

      {section === 'logins' && (
        <div className="space-y-4">
          <div className="card p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <SearchInput
                value={loginSearch}
                onChange={setLoginSearch}
                placeholder="Search email, IP or failure reason…"
                className="lg:w-[340px]"
              />
              <div className="flex flex-wrap items-center gap-2">
                <Select
                  value={loginRole}
                  onChange={(e) => setLoginRole(e.target.value)}
                  className="input-sm w-36"
                >
                  <option value="all">All roles</option>
                  <option value="superadmin">SuperAdmin</option>
                  <option value="owner">Owner</option>
                  <option value="member">Member</option>
                </Select>
                <Tabs tabs={LOGIN_TABS} value={loginResult} onChange={setLoginResult} className="w-fit" />
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="card p-4">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Total attempts</p>
              <p className="mt-1 text-xl font-extrabold text-ink">
                {(logins.data?.pagination?.total || 0).toLocaleString()}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Successful</p>
              <p className="mt-1 text-xl font-extrabold text-emerald-600">
                {logins.data?.summary?.success || 0}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Failed</p>
              <p className="mt-1 text-xl font-extrabold text-rose-600">{logins.data?.summary?.failed || 0}</p>
            </div>
            <div className="card p-4">
              <p className="text-[10px] uppercase tracking-wide text-slate-400">Last 24h failures</p>
              <p className="mt-1 text-xl font-extrabold text-amber-600">
                {logins.data?.summary?.last24Failed || 0}
              </p>
            </div>
          </div>

          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[950px]">
                <thead className="table-head">
                  <tr>
                    <th className="px-5 py-3">When</th>
                    <th className="px-4 py-3">Account</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">IP / device</th>
                    <th className="px-4 py-3">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logins.loading && !logins.data ? (
                    <tr>
                      <td colSpan="6">
                        <LoadingRows rows={7} cols={5} />
                      </td>
                    </tr>
                  ) : logins.error ? (
                    <tr>
                      <td colSpan="6" className="px-5 py-12 text-center text-sm text-rose-600">
                        {logins.error}
                      </td>
                    </tr>
                  ) : !logins.data?.items?.length ? (
                    <tr>
                      <td colSpan="6">
                        <NoRows title="No login events" description="Login activity will appear here." />
                      </td>
                    </tr>
                  ) : (
                    logins.data.items.map((event) => (
                      <tr
                        key={event._id}
                        className={cn('transition hover:bg-slate-50/70', !event.success && 'bg-rose-50/20')}
                      >
                        <td className="px-5 py-3.5">
                          <p className="text-[11px] font-semibold text-slate-700">
                            {formatDateTime(event.createdAt)}
                          </p>
                          <p className="text-[10px] text-slate-400">{relativeTime(event.createdAt)}</p>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="text-xs font-semibold text-slate-700">{event.email}</p>
                          <p className="text-[10px] text-slate-400">
                            {event.userAgent?.slice(0, 42) || 'Unknown device'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="text-[11px] capitalize text-slate-600">{event.role || '—'}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <SbBadge status={event.success ? 'success' : 'failed'}>
                            {event.success ? 'Success' : 'Failed'}
                          </SbBadge>
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-mono text-[10px] text-slate-500">{event.ip || '—'}</p>
                        </td>
                        <td className="px-4 py-3.5 text-[10px] text-slate-400">{event.reason || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Pager pagination={logins.data?.pagination} onPage={setLoginPage} />
          </div>
        </div>
      )}

      {section === 'threats' && (
        <div className="space-y-5">
          <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            Signals are heuristic: repeated failures grouped by email or IP over the last seven days. Review
            before taking account action.
          </div>
          <div className="grid gap-5 xl:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="section-title">Emails with repeated failures</h2>
                <p className="text-xs text-slate-500">Three or more failed attempts in seven days.</p>
              </div>
              <div className="divide-y divide-slate-100">
                {security.data?.suspiciousEmails?.length ? (
                  security.data.suspiciousEmails.map((row) => (
                    <div key={row._id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-ink">{row._id}</p>
                        <p className="truncate text-[10px] text-slate-400">
                          IPs: {(row.ips || []).join(', ') || 'unknown'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-rose-600">{row.count}</p>
                        <p className="text-[9px] text-slate-400">{relativeTime(row.lastAttempt)}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <NoRows
                    title="No repeated-email failures"
                    description="No email crossed the alert threshold."
                  />
                )}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="section-title">IPs with repeated failures</h2>
                <p className="text-xs text-slate-500">Five or more failed attempts in seven days.</p>
              </div>
              <div className="divide-y divide-slate-100">
                {security.data?.suspiciousIps?.length ? (
                  security.data.suspiciousIps.map((row) => (
                    <div key={row._id} className="flex items-center justify-between gap-3 px-5 py-3.5">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-bold text-ink">{row._id}</p>
                        <p className="truncate text-[10px] text-slate-400">
                          {(row.emails || []).slice(0, 3).join(', ')}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-rose-600">{row.count}</p>
                        <p className="text-[9px] text-slate-400">{relativeTime(row.lastAttempt)}</p>
                      </div>
                    </div>
                  ))
                ) : (
                  <NoRows title="No suspicious IPs" description="No IP crossed the alert threshold." />
                )}
              </div>
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-2">
            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="section-title">Recent failed attempts</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {security.data?.recentFailures?.map((event) => (
                  <div key={event._id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">{event.email}</p>
                      <p className="text-[10px] text-slate-400">
                        {event.ip} · {event.reason || 'Invalid credentials'}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400">{relativeTime(event.createdAt)}</span>
                  </div>
                ))}
                {!security.data?.recentFailures?.length && <NoRows title="No failed attempts" />}
              </div>
            </div>

            <div className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="section-title">SuperAdmin sign-ins</h2>
              </div>
              <div className="divide-y divide-slate-100">
                {security.data?.superadminLogins?.map((event) => (
                  <div key={event._id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="text-[11px] font-semibold text-slate-700">{event.email}</p>
                      <p className="text-[10px] text-slate-400">
                        {event.ip} · {event.userAgent?.slice(0, 36)}
                      </p>
                    </div>
                    <span className="text-[10px] text-slate-400">{relativeTime(event.createdAt)}</span>
                  </div>
                ))}
                {!security.data?.superadminLogins?.length && <NoRows title="No SuperAdmin sign-ins" />}
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(auditDetail)}
        onClose={() => setAuditDetail(null)}
        title="Audit event"
        subtitle={auditDetail ? humanizeAction(auditDetail.action) : ''}
        size="lg"
      >
        {auditDetail && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              {[
                ['Timestamp', formatDateTime(auditDetail.createdAt)],
                ['Actor', auditDetail.actorName || 'System'],
                ['Email', auditDetail.actorEmail],
                ['Request', `${auditDetail.method} ${auditDetail.path}`],
                ['Status code', auditDetail.statusCode || '—'],
                ['IP address', auditDetail.ip || '—'],
                ['Target type', auditDetail.targetType || '—'],
                ['Target ID', auditDetail.targetId || '—'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[9px] uppercase tracking-wide text-slate-400">{label}</p>
                  <p className="mt-0.5 break-all text-[11px] font-semibold text-slate-700">{value}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="label">Metadata</p>
              <pre className="max-h-72 overflow-auto rounded-xl bg-ink p-4 text-[11px] leading-relaxed text-white/70">
                {JSON.stringify(auditDetail.metadata || {}, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
