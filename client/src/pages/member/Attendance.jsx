import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Check, ChefHat, Moon, Sun, Sunrise } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { formatDate, monthKey, monthLabel } from '../../lib/utils';
import { EmptyState, Skeleton, StatCard } from '../../components/ui';

const MEALS = [
  ['breakfast', 'Breakfast', Sunrise, 'bg-amber-100 text-amber-700'],
  ['lunch', 'Lunch', Sun, 'bg-brand-100 text-brand-700'],
  ['dinner', 'Dinner', Moon, 'bg-indigo-100 text-indigo-700'],
];

export default function MemberAttendance() {
  const today = useApi('/meals/today');
  const [month, setMonth] = useState(monthKey());
  const statsApi = useApi(`/meals/stats?month=${month}`);
  const [record, setRecord] = useState({ breakfast: false, lunch: false, dinner: false });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (today.data?.record) {
      setRecord({
        breakfast: today.data.record.breakfast,
        lunch: today.data.record.lunch,
        dinner: today.data.record.dinner,
      });
    }
  }, [today.data]);

  const toggle = async (key) => {
    const next = { ...record, [key]: !record[key] };
    setRecord(next);
    setSaving(true);
    try {
      await api.post('/meals/me', next);
      toast.success(next[key] ? `${key} marked` : `${key} removed`);
      statsApi.reload();
    } catch (err) {
      setRecord(record);
      toast.error(errorMessage(err, 'Could not update attendance'));
    } finally {
      setSaving(false);
    }
  };

  const stats = statsApi.data?.stats || {};
  const records = [...(statsApi.data?.records || [])].reverse();
  const selfAllowed = today.data?.allowSelfAttendance !== false;

  return (
    <div className="animate-fadeUp space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-ink">Meal attendance</h1>
        <p className="text-xs text-slate-500">Your check-ins and monthly meal count</p>
      </div>

      <div className="card p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-ink">Today</h2>
            <p className="text-[11px] text-slate-400">{formatDate(new Date())}</p>
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            <ChefHat className="h-4 w-4" />
          </span>
        </div>
        {!selfAllowed ? (
          <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-[11px] text-slate-500">
            The mess owner marks attendance for all members.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2">
            {MEALS.map(([key, label, Icon]) => {
              const active = record[key];
              return (
                <button
                  key={key}
                  type="button"
                  disabled={saving}
                  onClick={() => toggle(key)}
                  className={`flex flex-col items-center gap-1.5 rounded-xl border py-3 text-[11px] font-semibold transition ${
                    active
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-slate-200 text-slate-400'
                  }`}
                >
                  {active ? <Check className="h-[18px] w-[18px]" /> : <Icon className="h-[18px] w-[18px]" />}
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-bold text-ink">Monthly summary</h2>
        <input
          type="month"
          value={month}
          onChange={(e) => setMonth(e.target.value || monthKey())}
          className="input-sm w-[145px]"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <StatCard
          label="Total meals"
          value={stats.totalMeals || 0}
          icon={ChefHat}
          tone="brand"
          hint={monthLabel(month)}
        />
        <StatCard label="Days recorded" value={stats.daysRecorded || 0} icon={CalendarDays} tone="teal" />
      </div>

      <div className="grid grid-cols-3 gap-2">
        {MEALS.map(([key, label, Icon, tone]) => (
          <div key={key} className="card flex flex-col items-center gap-1 py-3">
            <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${tone}`}>
              <Icon className="h-4 w-4" />
            </span>
            <span className="text-lg font-extrabold text-ink">{stats[key] || 0}</span>
            <span className="text-[10px] font-semibold text-slate-400">{label}</span>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="text-sm font-bold text-ink">Daily records</h2>
        </div>
        {statsApi.loading && !statsApi.data ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : !records.length ? (
          <EmptyState
            icon={CalendarDays}
            title="No meals recorded"
            description="Check in above or pick another month to see your history."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {records.map((r) => (
              <div key={r._id || r.date} className="flex items-center gap-3 px-4 py-2.5">
                <div className="w-24 shrink-0 text-[11px] font-semibold text-slate-600">
                  {new Date(`${r.date}T00:00:00`).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    weekday: 'short',
                  })}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {MEALS.map(([key, label, Icon, tone]) =>
                    r[key] ? (
                      <span
                        key={key}
                        className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold ${tone}`}
                      >
                        <Icon className="h-2.5 w-2.5" /> {label}
                      </span>
                    ) : null
                  )}
                  {!r.breakfast && !r.lunch && !r.dinner && (
                    <span className="text-[10px] italic text-slate-400">No meals</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
