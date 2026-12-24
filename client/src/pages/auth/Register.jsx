import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowRight, Building2, LockKeyhole, Mail, Phone, UserRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { errorMessage } from '../../lib/api';
import { Button, FieldRow, Input } from '../../components/ui';

export default function Register() {
  const { registerOwner } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: '',
    messName: '',
    email: '',
    phone: '',
    city: '',
    address: '',
    monthlyFee: '4500',
    password: '',
    confirm: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 10) return setError('Password must be at least 10 characters');
    if (form.password !== form.confirm) return setError('Passwords do not match');
    setLoading(true);
    try {
      const user = await registerOwner({
        name: form.name,
        messName: form.messName,
        email: form.email,
        phone: form.phone,
        city: form.city,
        address: form.address,
        monthlyFee: Number(form.monthlyFee) || undefined,
        password: form.password,
      });
      toast.success(`Your mess "${user.mess.name}" is ready`);
      navigate('/owner', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not create your workspace'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-cream px-4 py-10 sm:px-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-8 flex items-center justify-between">
          <Link to="/login" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-lg font-extrabold text-white shadow-glow">
              M
            </span>
            <div>
              <div className="text-xl font-extrabold tracking-tight text-ink">
                MessX<span className="text-brand-500">.</span>
              </div>
              <div className="text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Mess operations CRM
              </div>
            </div>
          </Link>
          <Link to="/login" className="text-xs font-semibold text-slate-500 hover:text-ink">
            Already have an account? <span className="text-brand-600">Sign in</span>
          </Link>
        </div>

        <div className="card overflow-hidden">
          <div className="relative bg-ink-900 px-6 py-7 text-white sm:px-8">
            <div className="surface-grid absolute inset-0 opacity-50" />
            <div className="relative">
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-brand-300">Start free</p>
              <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">
                Create your mess workspace
              </h1>
              <p className="mt-2 max-w-xl text-sm text-white/50">
                Set up your mess, invite members and automate billing and reminders from day one.
              </p>
            </div>
          </div>

          <form onSubmit={submit} className="space-y-6 px-6 py-7 sm:px-8">
            <div>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
                <Building2 className="h-4 w-4 text-brand-500" /> Mess details
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Mess name"
                  required
                  placeholder="Sunrise Mess"
                  value={form.messName}
                  onChange={set('messName')}
                />
                <Input label="City" placeholder="Bengaluru" value={form.city} onChange={set('city')} />
                <Input
                  label="Address"
                  placeholder="14 Lakeview Road"
                  value={form.address}
                  onChange={set('address')}
                  className="sm:col-span-2"
                />
                <Input
                  label="Default monthly fee (₹)"
                  type="number"
                  min="0"
                  value={form.monthlyFee}
                  onChange={set('monthlyFee')}
                  hint="You can add more plans later"
                />
              </div>
            </div>

            <div>
              <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-ink">
                <UserRound className="h-4 w-4 text-brand-500" /> Owner account
              </h2>
              <FieldRow>
                <Input
                  label="Your name"
                  required
                  placeholder="Arjun Mehta"
                  value={form.name}
                  onChange={set('name')}
                />
                <label className="block">
                  <span className="label">Email address</span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      required
                      className="input pl-10"
                      placeholder="owner@example.com"
                      value={form.email}
                      onChange={set('email')}
                    />
                  </div>
                </label>
                <label className="block">
                  <span className="label">Phone (WhatsApp)</span>
                  <div className="relative">
                    <Phone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="tel"
                      className="input pl-10"
                      placeholder="98765 43210"
                      value={form.phone}
                      onChange={set('phone')}
                    />
                  </div>
                </label>
                <span className="hidden sm:block" />
                <Input
                  label="Password"
                  type="password"
                  required
                  minLength={10}
                  maxLength={128}
                  placeholder="At least 10 characters"
                  value={form.password}
                  onChange={set('password')}
                />
                <Input
                  label="Confirm password"
                  type="password"
                  required
                  placeholder="Repeat your password"
                  value={form.confirm}
                  onChange={set('confirm')}
                />
              </FieldRow>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <LockKeyhole className="h-3.5 w-3.5" /> Your mess data stays private to your workspace.
              </p>
              <Button type="submit" variant="brand" loading={loading} className="w-full sm:w-auto">
                Create workspace <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
