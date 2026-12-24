import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Mail,
  Phone,
  Sparkles,
  UserRound,
  Utensils,
} from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { Button, Spinner } from '../../components/ui';
import { formatDate, money } from '../../lib/utils';

export default function AcceptInvite() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { acceptInvite } = useAuth();
  const [invitation, setInvitation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', password: '', confirm: '' });

  useEffect(() => {
    let active = true;
    api
      .get(`/invitations/token/${token}`)
      .then(({ data }) => {
        if (!active) return;
        setInvitation(data.invitation);
        setForm((prev) => ({ ...prev, name: data.invitation.name, phone: data.invitation.phone || '' }));
      })
      .catch((err) => active && setError(errorMessage(err, 'This invitation is not valid')))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    if (form.password.length < 10) return toast.error('Password must be at least 10 characters');
    if (form.password !== form.confirm) return toast.error('Passwords do not match');
    setSaving(true);
    try {
      await acceptInvite(token, { name: form.name, phone: form.phone, password: form.password });
      toast.success('Welcome to MessX!');
      navigate('/app', { replace: true });
    } catch (err) {
      toast.error(errorMessage(err, 'Could not activate your account'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-10">
      <div className="w-full max-w-xl">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-lg font-extrabold text-white shadow-glow">
            M
          </span>
          <div className="text-xl font-extrabold tracking-tight text-ink">
            MessX<span className="text-brand-500">.</span>
          </div>
        </div>

        {loading ? (
          <div className="card flex flex-col items-center gap-3 px-6 py-16">
            <Spinner className="h-6 w-6 text-brand-500" />
            <p className="text-sm text-slate-500">Checking your invitation…</p>
          </div>
        ) : error ? (
          <div className="card px-6 py-12 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-500">
              <Mail className="h-7 w-7" />
            </span>
            <h1 className="mt-4 text-xl font-extrabold text-ink">Invitation unavailable</h1>
            <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">{error}</p>
            <Link to="/login" className="btn-ghost mt-6">
              Go to sign in
            </Link>
          </div>
        ) : (
          <>
            <div className="card overflow-hidden">
              <div className="relative bg-ink-900 px-6 py-7 text-white sm:px-8">
                <div className="surface-grid absolute inset-0 opacity-50" />
                <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-500/25 blur-3xl" />
                <div className="relative">
                  <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-brand-300">
                    <Sparkles className="h-3.5 w-3.5" /> You are invited
                  </div>
                  <h1 className="mt-2 text-2xl font-extrabold tracking-tight">{invitation.mess?.name}</h1>
                  <p className="mt-1 text-sm text-white/50">
                    Set up your MessX membership and take care of everything from your phone.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2 text-[11px]">
                    {invitation.plan && (
                      <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold">
                        {invitation.plan.name} · {money(invitation.plan.monthlyFee)}/month
                      </span>
                    )}
                    <span className="rounded-full bg-white/10 px-2.5 py-1 font-semibold">
                      Joining {formatDate(invitation.joiningDate)}
                    </span>
                  </div>
                </div>
              </div>

              <form onSubmit={submit} className="space-y-4 px-6 py-6 sm:px-8">
                <div className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs text-slate-500">
                  Invited as <span className="font-semibold text-ink">{invitation.email}</span>
                </div>

                <label className="block">
                  <span className="label">Full name</span>
                  <div className="relative">
                    <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      required
                      className="input pl-10"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="label">Phone (WhatsApp)</span>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      className="input pl-10"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="98765 43210"
                    />
                  </div>
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="label">Create password</span>
                    <input
                      type="password"
                      required
                      minLength={10}
                      maxLength={128}
                      className="input"
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                    />
                  </label>
                  <label className="block">
                    <span className="label">Confirm password</span>
                    <input
                      type="password"
                      required
                      className="input"
                      value={form.confirm}
                      onChange={(e) => setForm({ ...form, confirm: e.target.value })}
                    />
                  </label>
                </div>

                <ul className="grid gap-2 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-[11px] text-slate-500 sm:grid-cols-3">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" /> Pay bills online
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CalendarDays className="h-3.5 w-3.5 text-brand-500" /> Apply for leave
                  </li>
                  <li className="flex items-center gap-1.5">
                    <Utensils className="h-3.5 w-3.5 text-teal-500" /> View daily menu
                  </li>
                </ul>

                <Button type="submit" variant="brand" loading={saving} className="w-full py-3">
                  Activate my account <ArrowRight className="h-4 w-4" />
                </Button>
              </form>
            </div>
            <p className="mt-5 text-center text-xs text-slate-500">
              Already activated?{' '}
              <Link to="/login" className="font-semibold text-brand-600">
                Sign in
              </Link>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
