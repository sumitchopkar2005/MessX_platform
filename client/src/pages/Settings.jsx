import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  BellRing,
  Building2,
  CreditCard,
  Download,
  KeyRound,
  Mail,
  MessageCircle,
  Save,
  Smartphone,
  UserRound,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import api, { errorMessage, uploadFile } from '../lib/api';
import { pushConfigured, enablePushNotifications } from '../lib/push';
import {
  Avatar,
  Button,
  FieldRow,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Tabs,
  Textarea,
  Toggle,
} from '../components/ui';

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const { data, loading, reload } = useApi('/mess');
  const { data: statusData, reload: reloadStatus } = useApi('/auth/channel-status');
  const { data: prefData, reload: reloadPrefs } = useApi('/notifications/preferences');
  const [tab, setTab] = useState('mess');
  const [busy, setBusy] = useState(false);
  const [mess, setMess] = useState(null);
  const [settings, setSettings] = useState(null);
  const [prefs, setPrefs] = useState({ inapp: true, email: true, whatsapp: true, push: true });
  const [account, setAccount] = useState({ name: '', phone: '', avatar: '' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [installPrompt, setInstallPrompt] = useState(null);
  const logoRef = useRef(null);

  useEffect(() => {
    if (data?.mess) {
      setMess({
        name: data.mess.name,
        address: data.mess.address || '',
        city: data.mess.city || '',
        contactEmail: data.mess.contactEmail || '',
        contactPhone: data.mess.contactPhone || '',
        logo: data.mess.logo || '',
      });
      setSettings(data.mess.settings);
    }
  }, [data]);

  useEffect(() => {
    if (prefData?.preferences) setPrefs(prefData.preferences);
  }, [prefData]);

  useEffect(() => {
    if (user) setAccount({ name: user.name || '', phone: user.phone || '', avatar: user.avatar || '' });
  }, [user]);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const saveMess = async () => {
    setBusy(true);
    try {
      await api.put('/mess', mess);
      toast.success('Mess profile updated');
      reload();
      const me = await api.get('/auth/me');
      setUser(me.data.user);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async () => {
    setBusy(true);
    try {
      const payload = { ...settings };
      payload.reminderDaysBefore = String(settings.reminderDaysBefore || '')
        .split(',')
        .map((v) => Number(v.trim()))
        .filter((v) => Number.isFinite(v) && v >= 0);
      await api.put('/mess', { settings: payload });
      toast.success('Policy updated — new invoices will use these rules');
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const savePrefs = async () => {
    setBusy(true);
    try {
      await api.put('/notifications/preferences', prefs);
      toast.success('Notification preferences saved');
      reloadPrefs();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const testNotification = async () => {
    setBusy(true);
    try {
      const { data: res } = await api.post('/notifications/test');
      const channels = res.notification?.channels || {};
      const summary = Object.entries(channels)
        .map(([k, v]) => `${k}: ${v.status}`)
        .join(' · ');
      toast.success(summary || 'Test notification sent');
      reloadStatus();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not send test notification'));
    } finally {
      setBusy(false);
    }
  };

  const enablePush = async () => {
    setBusy(true);
    const res = await enablePushNotifications();
    toast[res.ok ? 'success' : 'error'](res.message);
    setBusy(false);
  };

  const updateAccount = async () => {
    setBusy(true);
    try {
      const { data: res } = await api.put('/auth/profile', account);
      setUser(res.user);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (password.newPassword.length < 10) return toast.error('New password must be at least 10 characters');
    if (password.newPassword !== password.confirm) return toast.error('Passwords do not match');
    setBusy(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: password.currentPassword,
        newPassword: password.newPassword,
      });
      toast.success('Password changed');
      setPassword({ currentPassword: '', newPassword: '', confirm: '' });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const uploadLogo = async (file) => {
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setMess((prev) => ({ ...prev, logo: res.url }));
      toast.success('Logo uploaded — save to apply');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (loading || !mess || !settings) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-40" />
        ))}
      </div>
    );
  }

  const status = statusData || {};

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Workspace"
        title="Settings"
        subtitle="Mess profile, billing policies, leave rules and notification channels."
      />

      <div className="mb-4 overflow-x-auto">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'mess', label: 'Mess profile' },
            { value: 'billing', label: 'Billing policy' },
            { value: 'leave', label: 'Leave policy' },
            { value: 'notifications', label: 'Notifications' },
            { value: 'account', label: 'Account' },
          ]}
        />
      </div>

      {tab === 'mess' && (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="card p-5 lg:col-span-2">
            <h2 className="section-title flex items-center gap-2">
              <Building2 className="h-4 w-4 text-brand-500" /> Mess details
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Shown to members on invoices, receipts and their home screen.
            </p>
            <div className="space-y-4">
              <Input
                label="Mess name"
                value={mess.name}
                onChange={(e) => setMess({ ...mess, name: e.target.value })}
              />
              <FieldRow>
                <Input
                  label="City"
                  value={mess.city}
                  onChange={(e) => setMess({ ...mess, city: e.target.value })}
                />
                <Input
                  label="Contact phone"
                  value={mess.contactPhone}
                  onChange={(e) => setMess({ ...mess, contactPhone: e.target.value })}
                />
              </FieldRow>
              <Input
                label="Contact email"
                type="email"
                value={mess.contactEmail}
                onChange={(e) => setMess({ ...mess, contactEmail: e.target.value })}
              />
              <Textarea
                label="Address"
                value={mess.address}
                onChange={(e) => setMess({ ...mess, address: e.target.value })}
              />
              <div className="flex items-center gap-4 border-t border-slate-100 pt-4">
                <Avatar name={mess.name} src={mess.logo} size="lg" />
                <div>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => logoRef.current?.click()}>
                    <Download className="h-3.5 w-3.5" /> Upload logo
                  </button>
                  <p className="mt-1 text-[10px] text-slate-400">Square PNG or JPG works best</p>
                  <input
                    ref={logoRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => uploadLogo(e.target.files?.[0])}
                  />
                </div>
                <Button variant="brand" icon={Save} loading={busy} className="ml-auto" onClick={saveMess}>
                  Save profile
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card p-5">
              <h2 className="section-title flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-brand-500" /> Install MessX
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Run MessX like a native app with offline support and home-screen access.
              </p>
              <Button
                variant="brand"
                className="mt-4 w-full"
                icon={Download}
                onClick={async () => {
                  if (installPrompt) {
                    installPrompt.prompt();
                    const choice = await installPrompt.userChoice;
                    if (choice.outcome === 'accepted') toast.success('MessX installed');
                    setInstallPrompt(null);
                  } else {
                    toast('Use your browser menu → “Install app” or “Add to Home Screen”.', { icon: '📲' });
                  }
                }}
              >
                Install app
              </Button>
            </div>
            <div className="relative overflow-hidden rounded-2xl bg-ink-900 p-5 text-white">
              <div className="surface-grid absolute inset-0 opacity-40" />
              <div className="relative">
                <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-brand-300">
                  Workspace
                </div>
                <div className="mt-1 truncate text-lg font-extrabold">{user?.mess?.name}</div>
                <div className="mt-3 space-y-1 text-[11px] text-white/50">
                  <p>Owner · {user?.name}</p>
                  <p>{user?.email}</p>
                  <p>Currency · {mess.currency || user?.mess?.currency || 'INR'}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="card max-w-3xl p-5">
          <h2 className="section-title flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-brand-500" /> Billing policy
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            How monthly invoices, reminders and late fees behave for every member.
          </p>
          <div className="space-y-4">
            <FieldRow>
              <Input
                label="Invoice due day"
                type="number"
                min="1"
                max="28"
                value={settings.invoiceDueDay}
                onChange={(e) => setSettings({ ...settings, invoiceDueDay: Number(e.target.value) })}
                hint="Day of the billing cycle month"
              />
              <Input
                label="Generate invoices ahead (days)"
                type="number"
                min="0"
                max="30"
                value={settings.advanceBillingDays}
                onChange={(e) => setSettings({ ...settings, advanceBillingDays: Number(e.target.value) })}
              />
            </FieldRow>
            <FieldRow>
              <Input
                label="Grace days before overdue"
                type="number"
                min="0"
                max="30"
                value={settings.graceDays}
                onChange={(e) => setSettings({ ...settings, graceDays: Number(e.target.value) })}
              />
              <Input
                label="Late fee (%)"
                type="number"
                min="0"
                max="100"
                value={settings.lateFeePercent}
                onChange={(e) => setSettings({ ...settings, lateFeePercent: Number(e.target.value) })}
              />
            </FieldRow>
            <Input
              label="Reminder days before due date"
              value={
                Array.isArray(settings.reminderDaysBefore)
                  ? settings.reminderDaysBefore.join(', ')
                  : settings.reminderDaysBefore
              }
              onChange={(e) => setSettings({ ...settings, reminderDaysBefore: e.target.value })}
              hint="Comma separated, e.g. 3, 1, 0"
            />
            <div className="rounded-xl bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-500">
              Invoices are generated for each member’s monthly cycle, prorated from their joining date.
              Approved leave adjustments and advance credits are applied automatically.
            </div>
            <div className="flex justify-end">
              <Button variant="brand" icon={Save} loading={busy} onClick={saveSettings}>
                Save billing policy
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === 'leave' && (
        <div className="card max-w-3xl p-5">
          <h2 className="section-title flex items-center gap-2">
            <UserRound className="h-4 w-4 text-brand-500" /> Leave & attendance policy
          </h2>
          <p className="mb-4 text-xs text-slate-500">
            Control leave approvals, bill adjustments per leave day and member self check-in.
          </p>
          <div className="space-y-4">
            <FieldRow>
              <Select
                label="Leave billing adjustment"
                value={settings.leavePolicy.adjustmentMode}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    leavePolicy: { ...settings.leavePolicy, adjustmentMode: e.target.value },
                  })
                }
              >
                <option value="none">No adjustment</option>
                <option value="per_day">Per day percentage</option>
                <option value="percent">Flat percentage</option>
              </Select>
              <Input
                label="Percentage per leave day (%)"
                type="number"
                min="0"
                max="100"
                value={settings.leavePolicy.percentPerDay}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    leavePolicy: { ...settings.leavePolicy, percentPerDay: Number(e.target.value) },
                  })
                }
                hint="Used for per-day and percentage modes"
              />
            </FieldRow>
            <FieldRow>
              <Input
                label="Maximum adjustable days / month"
                type="number"
                min="0"
                max="31"
                value={settings.leavePolicy.maxAdjustDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    leavePolicy: { ...settings.leavePolicy, maxAdjustDays: Number(e.target.value) },
                  })
                }
              />
              <Input
                label="Minimum notice (days)"
                type="number"
                min="0"
                max="30"
                value={settings.leavePolicy.minNoticeDays}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    leavePolicy: { ...settings.leavePolicy, minNoticeDays: Number(e.target.value) },
                  })
                }
              />
            </FieldRow>
            <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-3">
              <Toggle
                label="Members can mark their own meal attendance"
                description="Turn off to let only the owner mark breakfast, lunch and dinner."
                checked={settings.allowSelfAttendance !== false}
                onChange={(v) => setSettings({ ...settings, allowSelfAttendance: v })}
              />
              <div className="border-t border-slate-200/60">
                <Toggle
                  label="Require owner approval for leave"
                  description="When on, leave requests await your review before billing adjustment."
                  checked={settings.leavePolicy.requiresApproval !== false}
                  onChange={(v) =>
                    setSettings({
                      ...settings,
                      leavePolicy: { ...settings.leavePolicy, requiresApproval: v },
                    })
                  }
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button variant="brand" icon={Save} loading={busy} onClick={saveSettings}>
                Save leave policy
              </Button>
            </div>
          </div>
        </div>
      )}

      {tab === 'notifications' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="section-title flex items-center gap-2">
              <BellRing className="h-4 w-4 text-brand-500" /> My notification preferences
            </h2>
            <p className="text-xs text-slate-500">Choose how MessX reaches you.</p>
            <div className="mt-2 divide-y divide-slate-100">
              <Toggle
                label="In-app"
                description="Bell icon and notification center."
                checked={prefs.inapp}
                onChange={(v) => setPrefs({ ...prefs, inapp: v })}
              />
              <Toggle
                label="Email"
                description="Invoices, payments and reminders."
                checked={prefs.email}
                onChange={(v) => setPrefs({ ...prefs, email: v })}
              />
              <Toggle
                label="WhatsApp"
                description="Time-sensitive updates."
                checked={prefs.whatsapp}
                onChange={(v) => setPrefs({ ...prefs, whatsapp: v })}
              />
              <Toggle
                label="Web push"
                description="Browser and installed-app alerts."
                checked={prefs.push}
                onChange={(v) => setPrefs({ ...prefs, push: v })}
              />
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="brand" icon={Save} loading={busy} onClick={savePrefs}>
                Save preferences
              </Button>
              <Button variant="ghost" icon={BellRing} onClick={testNotification} disabled={busy}>
                Send test
              </Button>
            </div>
          </div>

          <div className="space-y-4">
            <div className="card p-5">
              <h2 className="section-title">Delivery channels</h2>
              <p className="text-xs text-slate-500">Server-side integration status for this deployment.</p>
              <div className="mt-4 space-y-2.5">
                {[
                  ['Email (SMTP)', Mail, status.email?.configured],
                  ['WhatsApp Business', MessageCircle, status.whatsapp?.configured],
                  ['Firebase push', BellRing, status.push?.configured],
                ].map(([label, Icon, configured]) => (
                  <div
                    key={label}
                    className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2.5"
                  >
                    <span
                      className={`flex h-8 w-8 items-center justify-center rounded-lg ${configured ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <div className="flex-1">
                      <p className="text-xs font-semibold text-ink">{label}</p>
                      <p className="text-[10px] text-slate-400">
                        {configured ? 'Configured and ready' : 'Not configured — delivery is simulated'}
                      </p>
                    </div>
                    <span className={`badge ${configured ? 'badge-green' : 'badge-slate'}`}>
                      {configured ? 'Live' : 'Simulated'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-col gap-2">
                <Button
                  variant="ghost"
                  icon={Smartphone}
                  onClick={enablePush}
                  disabled={!pushConfigured || busy}
                  className="w-full"
                >
                  {pushConfigured ? 'Enable push on this device' : 'Push needs Firebase env vars'}
                </Button>
                <p className="text-[10px] leading-relaxed text-slate-400">
                  Add SMTP, WhatsApp Cloud API and Firebase credentials to the server environment to switch
                  simulated channels to live delivery. In-app notifications and realtime updates work without
                  any setup.
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-brand-100 bg-brand-50/60 p-4 text-[11px] leading-relaxed text-brand-800">
              MessX delivers every important event: invitations, invoices, payment approvals, leave decisions,
              menu updates, complaints and renewals. Reminders run automatically every morning.
            </div>
          </div>
        </div>
      )}

      {tab === 'account' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card p-5">
            <h2 className="section-title flex items-center gap-2">
              <UserRound className="h-4 w-4 text-brand-500" /> Your account
            </h2>
            <div className="mt-4 flex items-center gap-4">
              <Avatar name={account.name} src={account.avatar} size="xl" />
              <div className="flex-1">
                <Input
                  label="Display name"
                  value={account.name}
                  onChange={(e) => setAccount({ ...account, name: e.target.value })}
                />
              </div>
            </div>
            <div className="mt-4 space-y-4">
              <Input
                label="Phone"
                value={account.phone}
                onChange={(e) => setAccount({ ...account, phone: e.target.value })}
              />
              <Input
                label="Email"
                value={user?.email || ''}
                disabled
                hint="Contact support to change your sign-in email"
              />
              <div className="flex justify-end">
                <Button variant="brand" icon={Save} loading={busy} onClick={updateAccount}>
                  Save account
                </Button>
              </div>
            </div>
          </div>

          <div className="card p-5">
            <h2 className="section-title flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-brand-500" /> Change password
            </h2>
            <div className="mt-4 space-y-4">
              <Input
                label="Current password"
                type="password"
                value={password.currentPassword}
                onChange={(e) => setPassword({ ...password, currentPassword: e.target.value })}
              />
              <Input
                label="New password"
                type="password"
                value={password.newPassword}
                onChange={(e) => setPassword({ ...password, newPassword: e.target.value })}
              />
              <Input
                label="Confirm new password"
                type="password"
                value={password.confirm}
                onChange={(e) => setPassword({ ...password, confirm: e.target.value })}
              />
              <div className="flex justify-end">
                <Button variant="primary" icon={KeyRound} loading={busy} onClick={changePassword}>
                  Update password
                </Button>
              </div>
            </div>
          </div>

          <div className="card p-5 lg:col-span-2">
            <h2 className="section-title">Membership snapshot</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Invoice due day</div>
                <div className="mt-1 font-bold text-ink">{settings.invoiceDueDay}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Currency</div>
                <div className="mt-1 font-bold text-ink">{mess.currency || 'INR'}</div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Self attendance</div>
                <div className="mt-1 font-bold text-ink">
                  {settings.allowSelfAttendance === false ? 'Owner only' : 'Enabled'}
                </div>
              </div>
              <div className="rounded-xl bg-slate-50 p-3">
                <div className="text-[10px] uppercase tracking-wide text-slate-400">Leave adjustment</div>
                <div className="mt-1 font-bold capitalize text-ink">
                  {settings.leavePolicy.adjustmentMode.replace('_', ' ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
