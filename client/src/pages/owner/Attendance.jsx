import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, Check, ChefHat, Save, Sunrise, Sunset, UtensilsCrossed } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { monthKey, todayKey } from '../../lib/utils';
import { Avatar, Button, EmptyState, PageHeader, Skeleton, StatCard } from '../../components/ui';

const MEALS = [
  ['breakfast', 'Breakfast', Sunrise],
  ['lunch', 'Lunch', UtensilsCrossed],
  ['dinner', 'Dinner', Sunset],
];

export default function Attendance() {
  const [date, setDate] = useState(todayKey());
  const { data, loading, reload } = useApi(`/meals/today?date=${date}`);
  const { data: statsData } = useApi(`/meals/stats?month=${monthKey(date)}`);
  const [rows, setRows] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data?.members) return;
    setRows(
      Object.fromEntries(
        data.members.map((m) => [m.member._id, { breakfast: m.breakfast, lunch: m.lunch, dinner: m.dinner }])
      )
    );
  }, [data]);

  const members = data?.members || [];
  const stats = statsData?.stats || {};

  const counts = useMemo(() => {
    const values = Object.values(rows);
    return {
      breakfast: values.filter((r) => r.breakfast).length,
      lunch: values.filter((r) => r.lunch).length,
      dinner: values.filter((r) => r.dinner).length,
    };
  }, [rows]);

  const toggle = (memberId, meal) => {
    setRows((prev) => ({ ...prev, [memberId]: { ...prev[memberId], [meal]: !prev[memberId]?.[meal] } }));
  };

  const markAll = (meal) => {
    const allOn = members.every((m) => rows[m.member._id]?.[meal]);
    setRows((prev) => {
      const next = { ...prev };
      members.forEach((m) => {
        next[m.member._id] = { ...next[m.member._id], [meal]: !allOn };
      });
      return next;
    });
  };

  const save = async () => {
    setSaving(true);
    try {
      const records = members.map((m) => ({ memberId: m.member._id, ...rows[m.member._id] }));
      await api.post('/meals/bulk', { date, records });
      toast.success(`Attendance saved for ${records.length} member(s)`);
      reload();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save attendance'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Operations"
        title="Meal attendance"
        subtitle="Mark who is eating today. Members can also check in themselves if self-attendance is enabled."
        actions={
          <Button variant="brand" icon={Save} loading={saving} onClick={save}>
            Save attendance
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-card">
        <CalendarDays className="ml-1 h-4 w-4 text-slate-400" />
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="input-sm w-[160px]"
        />
        <span className="text-[11px] text-slate-400">
          Meal counts for{' '}
          {new Date(`${date}T00:00:00`).toLocaleDateString('en-IN', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          })}
        </span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" variant="ghost" onClick={() => setDate(todayKey())}>
            Today
          </Button>
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Breakfast"
          value={counts.breakfast || 0}
          hint={`${members.length} members`}
          icon={Sunrise}
          tone="amber"
        />
        <StatCard
          label="Lunch"
          value={counts.lunch || 0}
          hint={`${members.length} members`}
          icon={UtensilsCrossed}
          tone="brand"
        />
        <StatCard
          label="Dinner"
          value={counts.dinner || 0}
          hint={`${members.length} members`}
          icon={Sunset}
          tone="teal"
        />
        <StatCard
          label="Days recorded"
          value={stats.daysRecorded || 0}
          hint="This month"
          icon={ChefHat}
          tone="ink"
        />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="section-title">Member attendance</h2>
            <p className="text-[11px] text-slate-400">
              Tap a meal to toggle it. Unsaved changes are local until you save.
            </p>
          </div>
          <div className="flex gap-1.5">
            {MEALS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => markAll(key)}
                className="rounded-lg border border-slate-200 px-2 py-1 text-[10px] font-semibold text-slate-500 hover:border-brand-300 hover:text-brand-600"
              >
                All {label.toLowerCase()}
              </button>
            ))}
          </div>
        </div>

        {loading && !data ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : !members.length ? (
          <EmptyState
            icon={ChefHat}
            title="No active members"
            description="Add members to start tracking meal attendance."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {members.map((m) => (
              <div
                key={m.member._id}
                className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={m.member.name} src={m.member.avatar} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{m.member.name}</p>
                    <p className="text-[11px] text-slate-400">{m.member.memberCode}</p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {MEALS.map(([key, label, Icon]) => {
                    const active = rows[m.member._id]?.[key];
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggle(m.member._id, key)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[11px] font-semibold transition sm:w-28 ${
                          active
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-400 hover:border-slate-300'
                        }`}
                      >
                        {active ? <Check className="h-3.5 w-3.5" /> : <Icon className="h-3.5 w-3.5" />}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {!!members.length && (
          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/70 px-4 py-3">
            <span className="text-[11px] text-slate-500">
              Total meals today:{' '}
              <span className="font-bold text-ink">{counts.breakfast + counts.lunch + counts.dinner}</span>
            </span>
            <Button size="sm" variant="brand" icon={Save} loading={saving} onClick={save}>
              Save attendance
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
