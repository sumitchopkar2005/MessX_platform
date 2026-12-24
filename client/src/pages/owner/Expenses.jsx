import { useState } from 'react';
import toast from 'react-hot-toast';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowLeft,
  ArrowRight,
  IndianRupee,
  Pencil,
  Plus,
  Receipt,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { dateKey, formatDate, money, monthKey, monthLabel, prettyStatus, todayKey } from '../../lib/utils';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  FieldRow,
  Input,
  Modal,
  PageHeader,
  Select,
  Skeleton,
  StatCard,
  Textarea,
} from '../../components/ui';

const CATEGORIES = [
  'groceries',
  'vegetables',
  'utilities',
  'rent',
  'salaries',
  'maintenance',
  'gas',
  'transport',
  'equipment',
  'other',
];
const COLORS = [
  '#f97316',
  '#0f766e',
  '#182234',
  '#f59e0b',
  '#64748b',
  '#fb7185',
  '#38bdf8',
  '#84cc16',
  '#a855f7',
  '#94a3b8',
];

const EMPTY = { title: '', amount: '', category: 'groceries', date: todayKey(), notes: '' };

export default function Expenses() {
  const [month, setMonth] = useState(monthKey());
  const { data, loading, reload } = useApi(`/expenses?month=${month}`);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null);

  const expenses = data?.expenses || [];
  const byCategory = data?.byCategory || [];

  const shiftMonth = (delta) => {
    const [y, m] = month.split('-').map(Number);
    setMonth(monthKey(new Date(y, m - 1 + delta, 1)));
  };

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY,
      date:
        dateKey(new Date(`${month}-01T00:00:00`)) > todayKey()
          ? todayKey()
          : dateKey(new Date(`${month}-01T00:00:00`)),
    });
    setError('');
    setOpen(true);
  };

  const openEdit = (expense) => {
    setEditing(expense);
    setForm({
      title: expense.title,
      amount: String(expense.amount),
      category: expense.category,
      date: dateKey(expense.date),
      notes: expense.notes || '',
    });
    setError('');
    setOpen(true);
  };

  const submit = async () => {
    if (!form.title.trim()) return setError('Expense title is required');
    if (!(Number(form.amount) > 0)) return setError('Enter a valid amount');
    setSaving(true);
    setError('');
    try {
      const payload = { ...form, amount: Number(form.amount) };
      if (editing) {
        await api.put(`/expenses/${editing._id}`, payload);
        toast.success('Expense updated');
      } else {
        await api.post('/expenses', payload);
        toast.success('Expense recorded');
      }
      setOpen(false);
      reload();
    } catch (err) {
      setError(errorMessage(err, 'Could not save expense'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await api.delete(`/expenses/${confirm._id}`);
      toast.success('Expense deleted');
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const top = byCategory[0];

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Finance"
        title="Expenses"
        subtitle="Track where the mess money goes — groceries, utilities, staff and everything else."
        actions={
          <Button variant="brand" icon={Plus} onClick={openAdd}>
            Add expense
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-card">
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="icon-btn"
            onClick={() => shiftMonth(-1)}
            aria-label="Previous month"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-[120px] text-center text-sm font-bold text-ink">{monthLabel(month)}</div>
          <button type="button" className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month">
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value || monthKey())}
          className="input-sm w-[150px]"
        />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Total spent"
          value={money(data?.total || 0)}
          icon={IndianRupee}
          tone="ink"
          hint={monthLabel(month)}
        />
        <StatCard label="Entries" value={expenses.length} icon={Receipt} tone="brand" />
        <StatCard
          label="Top category"
          value={top ? prettyStatus(top.category) : '—'}
          icon={TrendingDown}
          tone="amber"
          hint={top ? money(top.total) : ''}
        />
        <StatCard
          label="Average expense"
          value={money(expenses.length ? (data?.total || 0) / expenses.length : 0)}
          icon={Receipt}
          tone="teal"
        />
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-2">
          <h2 className="section-title">Spend by category</h2>
          <p className="text-xs text-slate-500">{monthLabel(month)}</p>
          {!byCategory.length ? (
            <div className="flex h-[210px] items-center justify-center text-xs text-slate-400">
              No expenses recorded
            </div>
          ) : (
            <div className="mt-2 h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={byCategory}
                  layout="vertical"
                  margin={{ top: 4, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#eef2f6" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 9, fill: '#94a3b8' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="category"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={76}
                    tickFormatter={(v) => prettyStatus(v)}
                  />
                  <Tooltip
                    formatter={(v) => [money(v), 'Spent']}
                    contentStyle={{ borderRadius: 12, fontSize: 12, border: '1px solid #e2e8f0' }}
                  />
                  <Bar dataKey="total" radius={[0, 6, 6, 0]} maxBarSize={18}>
                    {byCategory.map((entry, i) => (
                      <Cell key={entry.category} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="card overflow-hidden lg:col-span-3">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="section-title">Expense log</h2>
            <span className="text-[11px] font-semibold text-slate-400">{expenses.length} entries</span>
          </div>
          {loading && !data ? (
            <div className="space-y-2 p-4">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12" />
              ))}
            </div>
          ) : !expenses.length ? (
            <EmptyState
              icon={Receipt}
              title="No expenses yet"
              description="Record groceries, rent, utilities and more to track your mess finances."
              action={
                <Button size="sm" variant="brand" icon={Plus} onClick={openAdd}>
                  Add expense
                </Button>
              }
            />
          ) : (
            <div className="max-h-[360px] divide-y divide-slate-100 overflow-y-auto">
              {expenses.map((e) => (
                <div key={e._id} className="group flex items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-50 text-slate-500">
                    <Receipt className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{e.title}</p>
                    <p className="text-[11px] text-slate-400">
                      {prettyStatus(e.category)} · {formatDate(e.date)}
                      {e.notes ? ` · ${e.notes}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-ink">{money(e.amount)}</span>
                  <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                    <button type="button" className="icon-btn" onClick={() => openEdit(e)} aria-label="Edit">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      className="icon-btn text-rose-500"
                      onClick={() => setConfirm(e)}
                      aria-label="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={editing ? 'Edit expense' : 'Add expense'}
        subtitle="Every rupee accounted for."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button variant="brand" loading={saving} onClick={submit}>
              {editing ? 'Save expense' : 'Add expense'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="Weekly vegetables"
          />
          <FieldRow>
            <Input
              label="Amount (₹)"
              type="number"
              min="0"
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              placeholder="2500"
            />
            <Select
              label="Category"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {prettyStatus(c)}
                </option>
              ))}
            </Select>
          </FieldRow>
          <Input
            label="Date"
            type="date"
            value={form.date}
            onChange={(e) => setForm({ ...form, date: e.target.value })}
          />
          <Textarea
            label="Notes"
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Vendor, quantity, invoice number…"
          />
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={saving}
        title="Delete expense?"
        message={`${confirm?.title} (${money(confirm?.amount)}) will be removed from your records.`}
        confirmLabel="Delete expense"
      />
    </div>
  );
}
