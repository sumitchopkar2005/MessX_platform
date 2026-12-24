import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../lib/api';
import { Button } from '../../components/ui';

function AuthShell({ children }) {
  return (
    <div className="flex min-h-screen bg-cream">
      <aside className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-ink-900 p-10 text-white lg:flex xl:p-14">
        <div className="surface-grid absolute inset-0 opacity-70" />
        <div className="absolute -right-24 top-24 h-72 w-72 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="absolute -bottom-20 -left-20 h-72 w-72 rounded-full bg-teal-500/10 blur-3xl" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-500 text-xl font-extrabold text-white shadow-glow">
              M
            </span>
            <div>
              <div className="text-2xl font-extrabold tracking-tight">
                MessX<span className="text-brand-500">.</span>
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">
                Mess operations CRM
              </div>
            </div>
          </div>
          <h2 className="mt-16 max-w-md text-[38px] font-extrabold leading-[1.08] tracking-tight">
            The digital operating system for your mess.
          </h2>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/50">
            Billing, payments, leave, menus and member communication — run everything from one calm, premium
            workspace.
          </p>
        </div>

        <div className="relative mt-12 space-y-3">
          <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold">Payment verified</p>
              <p className="text-xs text-white/40">Rahul paid ₹4,500 for November · receipt issued</p>
            </div>
            <span className="ml-auto rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              Approved
            </span>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/20 text-brand-300">
              <UtensilsCrossed className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold">This week’s menu is live</p>
              <p className="text-xs text-white/40">Notified 5 members on app, email and WhatsApp</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.05] p-4 backdrop-blur">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300">
              <Sparkles className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-semibold">Leave adjustment applied</p>
              <p className="text-xs text-white/40">3 days approved · ₹450 deducted from the bill</p>
            </div>
          </div>
        </div>

        <div className="relative mt-10 text-[10px] uppercase tracking-[0.18em] text-white/25">
          Built for mess owners and members
        </div>
      </aside>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(form.email.trim(), form.password);
      toast.success(`Welcome back, ${user.name.split(' ')[0]}`);
      navigate(user.role === 'superadmin' ? '/admin' : user.role === 'owner' ? '/owner' : '/app', {
        replace: true,
      });
    } catch (err) {
      setError(errorMessage(err, 'Could not sign in'));
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (email, password) => {
    setForm({ email, password });
    setError('');
  };

  return (
    <AuthShell>
      <div className="mb-8 flex items-center gap-3 lg:hidden">
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-lg font-extrabold text-white shadow-glow">
          M
        </span>
        <div className="text-xl font-extrabold tracking-tight">
          MessX<span className="text-brand-500">.</span>
        </div>
      </div>
      <div className="mb-8">
        <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-600">Welcome back</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Sign in to MessX</h1>
        <p className="mt-2 text-sm text-slate-500">One workspace for your mess — owners and members.</p>
      </div>

      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="label">Email address</span>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="email"
              autoComplete="email"
              required
              className="input pl-10"
              placeholder="you@example.com"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
        </label>
        <label className="block">
          <span className="label">Password</span>
          <div className="relative">
            <LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              className="input pl-10 pr-11"
              placeholder="••••••••"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-ink"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </label>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <Button type="submit" variant="brand" loading={loading} className="w-full py-3">
          Sign in <ArrowRight className="h-4 w-4" />
        </Button>
      </form>

      <p className="mt-5 text-center text-xs text-slate-500">
        New mess owner?{' '}
        <Link to="/register" className="font-semibold text-brand-600 hover:text-brand-700">
          Create your mess
        </Link>
      </p>

      {import.meta.env.VITE_ENABLE_DEMO_LOGIN === 'true' && (
        <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white/60 p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Demo workspace</p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => quickFill('owner@messx.app', 'password123')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-brand-300"
            >
              <span className="block text-xs font-bold text-ink">Owner</span>
              <span className="block truncate text-[11px] text-slate-400">owner@messx.app</span>
            </button>
            <button
              type="button"
              onClick={() => quickFill('aditya@messx.app', 'member123')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-brand-300"
            >
              <span className="block text-xs font-bold text-ink">Member</span>
              <span className="block truncate text-[11px] text-slate-400">aditya@messx.app</span>
            </button>
            <button
              type="button"
              onClick={() => quickFill('superadmin@messx.app', 'superadmin123')}
              className="rounded-xl border border-brand-200 bg-brand-50/60 px-3 py-2 text-left transition hover:border-brand-400 sm:col-span-2"
            >
              <span className="flex items-center gap-1.5 text-xs font-bold text-brand-700">
                <ShieldCheck className="h-3.5 w-3.5" /> SuperAdmin
              </span>
              <span className="block truncate text-[11px] text-brand-600/70">
                superadmin@messx.app · full platform control
              </span>
            </button>
          </div>
        </div>
      )}
    </AuthShell>
  );
}
