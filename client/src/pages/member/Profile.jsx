import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  BellRing,
  Download,
  KeyRound,
  LogOut,
  Pencil,
  Percent,
  Smartphone,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage, uploadFile } from '../../lib/api';
import { enablePushNotifications, pushConfigured } from '../../lib/push';
import { formatDate, money } from '../../lib/utils';
import { Avatar, Button, FieldRow, Input, Modal, Skeleton, Toggle } from '../../components/ui';

export default function MemberProfile() {
  const { user, setUser, logout } = useAuth();
  const summary = useApi('/billing/summary');
  const prefsApi = useApi('/notifications/preferences');
  const [prefs, setPrefs] = useState({ inapp: true, email: true, whatsapp: true, push: true });
  const [editOpen, setEditOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [form, setForm] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    avatar: user?.avatar || '',
  });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => {
    if (prefsApi.data?.preferences) setPrefs(prefsApi.data.preferences);
  }, [prefsApi.data]);

  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const currency = user?.mess?.currency || 'INR';
  const s = summary.data || {};
  const plan = user?.plan;
  const discount = user?.discount || { type: 'none', value: 0 };

  const uploadAvatar = async (file) => {
    if (!file) return;
    try {
      const res = await uploadFile(file);
      setForm((prev) => ({ ...prev, avatar: res.url }));
      toast.success('Photo ready — save to apply');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const saveProfile = async () => {
    if (!form.name.trim()) return toast.error('Name is required');
    setBusy(true);
    try {
      const { data } = await api.put('/auth/profile', form);
      setUser(data.user);
      toast.success('Profile updated');
      setEditOpen(false);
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
      prefsApi.reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async () => {
    if (pw.newPassword.length < 10) return toast.error('New password must be at least 10 characters');
    if (pw.newPassword !== pw.confirm) return toast.error('Passwords do not match');
    setBusy(true);
    try {
      await api.post('/auth/change-password', {
        currentPassword: pw.currentPassword,
        newPassword: pw.newPassword,
      });
      toast.success('Password changed');
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      setPwOpen(false);
    } catch (err) {
      toast.error(errorMessage(err));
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

  const install = async () => {
    if (installPrompt) {
      installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') toast.success('MessX installed');
      setInstallPrompt(null);
    } else {
      toast('Use your browser menu → “Install app” or “Add to Home Screen”.', { icon: '📲' });
    }
  };

  if (!user) return <Skeleton className="h-64" />;

  return (
    <div className="animate-fadeUp space-y-4">
      <div className="relative overflow-hidden rounded-3xl bg-ink-900 p-5 text-white">
        <div className="surface-grid absolute inset-0 opacity-40" />
        <div className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-brand-500/25 blur-3xl" />
        <div className="relative flex items-center gap-4">
          <Avatar name={user.name} src={user.avatar} size="xl" ring />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-extrabold tracking-tight">{user.name}</h1>
            <p className="text-[11px] text-white/50">
              {user.memberCode} · {user.email}
            </p>
            <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-[10px] font-semibold text-brand-200">
              <Sparkles className="h-2.5 w-2.5" /> {plan?.name || 'Member'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 transition hover:bg-white/10"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="relative mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
          <div>
            <div className="text-[9px] uppercase tracking-wide text-white/40">Plan fee</div>
            <div className="mt-0.5 text-xs font-bold">{money(plan?.monthlyFee || 0, currency)}</div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-white/40">Total paid</div>
            <div className="mt-0.5 text-xs font-bold">{money(s.totalPaid || 0, currency)}</div>
          </div>
          <div>
            <div className="text-[9px] uppercase tracking-wide text-white/40">Due</div>
            <div
              className={`mt-0.5 text-xs font-bold ${s.outstanding ? 'text-amber-300' : 'text-emerald-300'}`}
            >
              {money(s.outstanding || 0, currency)}
            </div>
          </div>
        </div>
      </div>

      <div className="card p-4">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
          <UserRound className="h-4 w-4 text-brand-500" /> Membership
        </h2>
        <div className="mt-3 grid grid-cols-2 gap-3 text-[11px]">
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">Joined</div>
            <div className="mt-0.5 font-semibold text-ink">{formatDate(user.joiningDate)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">Billing cycle</div>
            <div className="mt-0.5 font-semibold text-ink">
              Starts {formatDate(user.cycleStart || user.joiningDate)}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">Phone</div>
            <div className="mt-0.5 font-semibold text-ink">{user.phone || 'Not added'}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wide text-slate-400">Discount</div>
            <div className="mt-0.5 font-semibold text-ink">
              {discount.type === 'percent'
                ? `${discount.value}% off`
                : discount.type === 'flat'
                  ? `${money(discount.value, currency)} off`
                  : 'None'}
            </div>
          </div>
        </div>
        <div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
            <Wallet className="h-3.5 w-3.5" /> Advance credit
          </span>
          <span className="text-sm font-extrabold text-emerald-700">
            {money(user.creditBalance || 0, currency)}
          </span>
        </div>
      </div>

      <div className="card p-4">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
          <BellRing className="h-4 w-4 text-brand-500" /> Notifications
        </h2>
        <p className="text-[11px] text-slate-400">
          Choose how we remind you about bills, leaves and menu updates.
        </p>
        <div className="mt-1 divide-y divide-slate-100">
          <Toggle
            label="In-app"
            description="Notification center and bell"
            checked={prefs.inapp}
            onChange={(v) => setPrefs({ ...prefs, inapp: v })}
          />
          <Toggle
            label="Email"
            description="Invoices and reminders"
            checked={prefs.email}
            onChange={(v) => setPrefs({ ...prefs, email: v })}
          />
          <Toggle
            label="WhatsApp"
            description="Urgent and payment updates"
            checked={prefs.whatsapp}
            onChange={(v) => setPrefs({ ...prefs, whatsapp: v })}
          />
          <Toggle
            label="Push"
            description="Browser and installed app"
            checked={prefs.push}
            onChange={(v) => setPrefs({ ...prefs, push: v })}
          />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="brand" loading={busy} onClick={savePrefs}>
            Save preferences
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={Smartphone}
            onClick={enablePush}
            disabled={!pushConfigured || busy}
          >
            {pushConfigured ? 'Enable push on device' : 'Push not configured'}
          </Button>
        </div>
        {!pushConfigured && (
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            In-app notifications work now. Web push turns on when Firebase keys are configured by the mess
            owner.
          </p>
        )}
      </div>

      <div className="card p-4">
        <h2 className="flex items-center gap-1.5 text-sm font-bold text-ink">
          <Download className="h-4 w-4 text-brand-500" /> Install MessX
        </h2>
        <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">
          Add MessX to your home screen for one-tap access to bills, menus and leave.
        </p>
        <Button variant="primary" size="sm" icon={Download} className="mt-3 w-full" onClick={install}>
          Install app
        </Button>
      </div>

      <div className="card divide-y divide-slate-100">
        <button
          type="button"
          onClick={() => setPwOpen(true)}
          className="flex w-full items-center gap-3 px-4 py-3.5 text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <KeyRound className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <p className="text-xs font-semibold text-ink">Change password</p>
            <p className="text-[10px] text-slate-400">Keep your account secure</p>
          </div>
        </button>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <Percent className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <p className="text-xs font-semibold text-ink">Account status</p>
            <p className="text-[10px] capitalize text-slate-400">{user.status} member</p>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={logout}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white py-3 text-xs font-bold text-rose-600 transition hover:bg-rose-50"
      >
        <LogOut className="h-4 w-4" /> Sign out
      </button>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit profile"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="brand" loading={busy} onClick={saveProfile}>
              Save profile
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center gap-4">
            <Avatar name={form.name} src={form.avatar} size="xl" />
            <div>
              <button type="button" className="btn-ghost btn-sm" onClick={() => fileRef.current?.click()}>
                Change photo
              </button>
              <p className="mt-1 text-[10px] text-slate-400">JPG or PNG, square works best</p>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => uploadAvatar(e.target.files?.[0])}
              />
            </div>
          </div>
          <Input
            label="Full name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <Input
            label="Phone"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="+91…"
          />
          <Input
            label="Email"
            value={user.email}
            disabled
            hint="Email is your sign-in ID and cannot be changed here"
          />
        </div>
      </Modal>

      <Modal
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        title="Change password"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPwOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button variant="brand" loading={busy} onClick={changePassword}>
              Update password
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Current password"
            type="password"
            value={pw.currentPassword}
            onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })}
          />
          <FieldRow>
            <Input
              label="New password"
              type="password"
              value={pw.newPassword}
              onChange={(e) => setPw({ ...pw, newPassword: e.target.value })}
            />
            <Input
              label="Confirm"
              type="password"
              value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })}
            />
          </FieldRow>
        </div>
      </Modal>
    </div>
  );
}
