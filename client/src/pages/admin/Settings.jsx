import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Building2,
  CreditCard,
  MessageCircle,
  Save,
  Send,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import api, { errorMessage } from '../../lib/api';
import { useApi } from '../../hooks/useApi';
import { Button, Input, PageHeader, Select, Skeleton, Tabs, Textarea } from '../../components/ui';
import { cn } from '../../lib/utils';

const SECTIONS = [
  { value: 'brand', label: 'Brand' },
  { value: 'billing', label: 'Billing' },
  { value: 'communication', label: 'Communication' },
  { value: 'policies', label: 'Policies' },
  { value: 'maintenance', label: 'Maintenance' },
];

function ChannelCard({ title, status, children, icon: Icon }) {
  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold text-ink">
          <Icon className="h-4 w-4 text-brand-500" /> {title}
        </div>
        <span
          className={cn(
            'rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wide',
            status ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
          )}
        >
          {status ? 'Configured' : 'Not configured'}
        </span>
      </div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

export default function AdminSettings() {
  const { data, loading, error, reload } = useApi('/admin/settings');
  const [section, setSection] = useState('brand');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState('');
  const [testEmail, setTestEmail] = useState('');
  const [testPhone, setTestPhone] = useState('');

  useEffect(() => {
    if (!data?.settings) return;
    setForm(JSON.parse(JSON.stringify(data.settings)));
  }, [data]);

  const setSectionField = (group, key, value) => {
    setForm((current) => ({ ...current, [group]: { ...current[group], [key]: value } }));
  };

  const save = async () => {
    if (!form) return;
    if (!form.brand.name.trim()) return toast.error('Brand name is required');
    setSaving(true);
    try {
      await api.put('/admin/settings', {
        brand: form.brand,
        billing: form.billing,
        communication: form.communication,
        policies: form.policies,
        maintenance: form.maintenance,
      });
      toast.success('Platform settings saved');
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const testProvider = async (type) => {
    setTesting(type);
    try {
      const path = type === 'email' ? '/admin/settings/test-email' : '/admin/settings/test-whatsapp';
      const payload = type === 'email' ? { to: testEmail || undefined } : { to: testPhone };
      const { data: result } = await api.post(path, payload);
      if (result.status === 'sent') toast.success(result.message);
      else toast.error(result.message);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTesting('');
    }
  };

  if (loading && !form) {
    return (
      <div>
        <PageHeader eyebrow="Governance" title="Platform settings" />
        <div className="card h-[500px] p-6">
          <Skeleton className="h-full w-full" />
        </div>
      </div>
    );
  }
  if (error || !form)
    return (
      <div className="card p-8 text-center text-sm text-rose-600">{error || 'Could not load settings'}</div>
    );

  const channels = data.channels || {};

  return (
    <div>
      <PageHeader
        eyebrow="Governance"
        title="Platform settings"
        subtitle="Brand identity, billing rules, delivery providers, policies and maintenance mode."
        actions={
          <Button variant="brand" icon={Save} loading={saving} onClick={save}>
            Save settings
          </Button>
        }
      />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Tabs tabs={SECTIONS} value={section} onChange={setSection} className="w-fit" />
        <p className="text-[11px] text-slate-400">All changes are audit logged.</p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_300px]">
        <div className="space-y-5">
          {section === 'brand' && (
            <div className="card p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-2">
                <Building2 className="h-4 w-4 text-brand-500" />
                <h2 className="section-title">Brand identity</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Platform name"
                  value={form.brand.name}
                  onChange={(e) => setSectionField('brand', 'name', e.target.value)}
                />
                <Input
                  label="Tagline"
                  value={form.brand.tagline}
                  onChange={(e) => setSectionField('brand', 'tagline', e.target.value)}
                />
                <Input
                  label="Support email"
                  type="email"
                  value={form.brand.supportEmail}
                  onChange={(e) => setSectionField('brand', 'supportEmail', e.target.value)}
                />
                <Input
                  label="Support phone"
                  value={form.brand.supportPhone}
                  onChange={(e) => setSectionField('brand', 'supportPhone', e.target.value)}
                />
                <Input
                  label="Logo URL"
                  value={form.brand.logo}
                  onChange={(e) => setSectionField('brand', 'logo', e.target.value)}
                  placeholder="https://…"
                />
                <div>
                  <p className="label">Primary color</p>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={form.brand.primaryColor || '#f97316'}
                      onChange={(e) => setSectionField('brand', 'primaryColor', e.target.value)}
                      className="h-11 w-14 cursor-pointer rounded-xl border border-slate-200 bg-white p-1"
                    />
                    <Input
                      value={form.brand.primaryColor}
                      onChange={(e) => setSectionField('brand', 'primaryColor', e.target.value)}
                    />
                  </div>
                </div>
              </div>
              <div className="mt-5 rounded-xl bg-slate-50 p-4">
                <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Preview</p>
                <div className="mt-2 flex items-center gap-3">
                  {form.brand.logo ? (
                    <img src={form.brand.logo} alt="logo" className="h-10 w-10 rounded-xl object-cover" />
                  ) : (
                    <span
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-extrabold text-white"
                      style={{ backgroundColor: form.brand.primaryColor || '#f97316' }}
                    >
                      M
                    </span>
                  )}
                  <div>
                    <p className="text-sm font-extrabold text-ink">
                      {form.brand.name || 'MessX'}
                      <span style={{ color: form.brand.primaryColor || '#f97316' }}>.</span>
                    </p>
                    <p className="text-[11px] text-slate-500">{form.brand.tagline}</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {section === 'billing' && (
            <div className="card p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-brand-500" />
                <h2 className="section-title">Billing & renewals</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Currency"
                  value={form.billing.currency}
                  onChange={(e) => setSectionField('billing', 'currency', e.target.value.toUpperCase())}
                  maxLength={3}
                />
                <div>
                  <p className="label">Payment gateway</p>
                  <Select
                    value={form.billing.gateway}
                    onChange={(e) => setSectionField('billing', 'gateway', e.target.value)}
                  >
                    {['manual', 'razorpay', 'stripe', 'other'].map((gateway) => (
                      <option key={gateway} value={gateway}>
                        {gateway}
                      </option>
                    ))}
                  </Select>
                </div>
                <Input
                  label="Invoice prefix"
                  value={form.billing.invoicePrefix}
                  onChange={(e) => setSectionField('billing', 'invoicePrefix', e.target.value.toUpperCase())}
                  maxLength={8}
                />
                <Input
                  label="Grace days"
                  type="number"
                  min="0"
                  max="90"
                  value={form.billing.graceDays}
                  onChange={(e) => setSectionField('billing', 'graceDays', Number(e.target.value))}
                />
                <Input
                  label="Default trial days"
                  type="number"
                  min="0"
                  max="365"
                  value={form.billing.defaultTrialDays}
                  onChange={(e) => setSectionField('billing', 'defaultTrialDays', Number(e.target.value))}
                />
                <Input
                  label="Renewal reminder days"
                  type="number"
                  min="1"
                  max="60"
                  value={form.billing.renewalReminderDays}
                  onChange={(e) => setSectionField('billing', 'renewalReminderDays', Number(e.target.value))}
                />
              </div>
              <Input
                label="Gateway public key"
                value={form.billing.publicKey}
                onChange={(e) => setSectionField('billing', 'publicKey', e.target.value)}
                className="mt-4"
                placeholder="Publishable key only — secrets stay in server environment"
              />
              <div className="mt-5 flex flex-wrap gap-4 rounded-xl bg-slate-50 p-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.billing.gatewayEnabled}
                    onChange={(e) => setSectionField('billing', 'gatewayEnabled', e.target.checked)}
                  />{' '}
                  Gateway enabled
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                  <input
                    type="checkbox"
                    checked={form.billing.testMode}
                    onChange={(e) => setSectionField('billing', 'testMode', e.target.checked)}
                  />{' '}
                  Test mode
                </label>
              </div>
              <p className="mt-2 text-[11px] text-slate-400">
                Gateway status: {channels.gateway?.configured ? 'credentials detected' : 'not configured'} ·
                provider: {channels.gateway?.provider}.
              </p>
            </div>
          )}

          {section === 'communication' && (
            <div className="space-y-5">
              <div className="card p-5 sm:p-6">
                <div className="mb-4 flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4 text-brand-500" />
                  <h2 className="section-title">Sender defaults</h2>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input
                    label="From name"
                    value={form.communication.fromName}
                    onChange={(e) => setSectionField('communication', 'fromName', e.target.value)}
                  />
                  <Input
                    label="Reply-to email"
                    value={form.communication.replyTo}
                    onChange={(e) => setSectionField('communication', 'replyTo', e.target.value)}
                  />
                  <Input
                    label="WhatsApp sender"
                    value={form.communication.whatsappSender}
                    onChange={(e) => setSectionField('communication', 'whatsappSender', e.target.value)}
                  />
                  <Input
                    label="Default country code"
                    value={form.communication.defaultCountry}
                    onChange={(e) => setSectionField('communication', 'defaultCountry', e.target.value)}
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <ChannelCard title="Email (SMTP)" status={channels.email?.configured} icon={Send}>
                  <p className="text-[10px] text-slate-400">From: {channels.email?.from}</p>
                  <div className="mt-2 flex gap-2">
                    <Input
                      value={testEmail}
                      onChange={(e) => setTestEmail(e.target.value)}
                      placeholder="you@messx.app"
                      className="input-sm"
                    />
                    <Button
                      variant="ghost"
                      loading={testing === 'email'}
                      onClick={() => testProvider('email')}
                    >
                      Test
                    </Button>
                  </div>
                </ChannelCard>
                <ChannelCard title="WhatsApp" status={channels.whatsapp?.configured} icon={MessageCircle}>
                  <p className="text-[10px] text-slate-400">Requires a WhatsApp Business provider.</p>
                  <div className="mt-2 flex gap-2">
                    <Input
                      value={testPhone}
                      onChange={(e) => setTestPhone(e.target.value)}
                      placeholder="+91…"
                      className="input-sm"
                    />
                    <Button
                      variant="ghost"
                      loading={testing === 'whatsapp'}
                      onClick={() => testProvider('whatsapp')}
                    >
                      Test
                    </Button>
                  </div>
                </ChannelCard>
                <ChannelCard title="Push notifications" status={channels.push?.configured} icon={ShieldCheck}>
                  <p className="text-[10px] text-slate-400">
                    Firebase Cloud Messaging configuration is managed by server environment variables.
                  </p>
                </ChannelCard>
              </div>
            </div>
          )}

          {section === 'policies' && (
            <div className="card p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-brand-500" />
                <h2 className="section-title">Policies & retention</h2>
              </div>
              <div className="space-y-4">
                <Input
                  label="Terms of service URL"
                  value={form.policies.termsUrl}
                  onChange={(e) => setSectionField('policies', 'termsUrl', e.target.value)}
                  placeholder="https://messx.app/terms"
                />
                <Input
                  label="Privacy policy URL"
                  value={form.policies.privacyUrl}
                  onChange={(e) => setSectionField('policies', 'privacyUrl', e.target.value)}
                  placeholder="https://messx.app/privacy"
                />
                <Textarea
                  label="Refund policy summary"
                  value={form.policies.refundPolicy}
                  onChange={(e) => setSectionField('policies', 'refundPolicy', e.target.value)}
                />
                <Input
                  label="Member data retention (days)"
                  type="number"
                  min="0"
                  value={form.policies.memberDataRetentionDays}
                  onChange={(e) =>
                    setSectionField('policies', 'memberDataRetentionDays', Number(e.target.value))
                  }
                />
                <p className="text-[11px] text-slate-400">
                  A retention value of 0 means data is retained until the owner removes it.
                </p>
              </div>
            </div>
          )}

          {section === 'maintenance' && (
            <div className="card p-5 sm:p-6">
              <div className="mb-5 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" />
                <h2 className="section-title">Maintenance mode</h2>
              </div>
              <div
                className={cn(
                  'rounded-2xl border p-4',
                  form.maintenance.enabled ? 'border-rose-200 bg-rose-50' : 'border-slate-200 bg-slate-50'
                )}
              >
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={form.maintenance.enabled}
                    onChange={(e) => setSectionField('maintenance', 'enabled', e.target.checked)}
                  />
                  <div>
                    <p className="text-sm font-bold text-ink">Enable platform maintenance window</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      All owners and members receive a maintenance response. SuperAdmin access remains
                      available so you can finish work and restore service.
                    </p>
                  </div>
                </label>
              </div>
              <Textarea
                label="Maintenance message"
                value={form.maintenance.message}
                onChange={(e) => setSectionField('maintenance', 'message', e.target.value)}
                className="mt-4"
              />
              {form.maintenance.enabled && (
                <p className="mt-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-[11px] text-rose-700">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> Saving with maintenance enabled
                  will immediately block owner and member access.
                </p>
              )}
            </div>
          )}
        </div>

        <aside className="space-y-4">
          <div className="card p-5">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-400">Platform health</h3>
            <div className="mt-3 space-y-2.5 text-xs">
              {[
                ['Email', channels.email?.configured],
                ['WhatsApp', channels.whatsapp?.configured],
                ['Push', channels.push?.configured],
                ['Gateway', channels.gateway?.configured],
              ].map(([label, configured]) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-slate-500">{label}</span>
                  <span
                    className={cn(
                      'flex items-center gap-1.5 font-semibold',
                      configured ? 'text-emerald-600' : 'text-amber-600'
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        configured ? 'bg-emerald-500' : 'bg-amber-500'
                      )}
                    />
                    {configured ? 'Ready' : 'Setup needed'}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl bg-ink p-5 text-white">
            <ShieldCheck className="h-5 w-5 text-brand-300" />
            <p className="mt-3 text-sm font-bold">Secrets stay server-side</p>
            <p className="mt-1 text-[11px] leading-relaxed text-white/45">
              SMTP passwords, gateway secrets and FCM credentials belong in the server environment, never in
              this settings form.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
