import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  CalendarDays,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Copy,
  Megaphone,
  Save,
  Trash2,
} from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import api, { errorMessage } from '../../lib/api';
import { addDays, dateKey, formatDate, mondayOf, weekDays } from '../../lib/utils';
import { Badge, Button, ConfirmDialog, EmptyState, PageHeader, Skeleton } from '../../components/ui';

const MEAL_FIELDS = [
  ['breakfast', 'Breakfast', 'Poha, tea, fruit'],
  ['lunch', 'Lunch', 'Dal, rice, roti, sabzi'],
  ['dinner', 'Dinner', 'Paneer, roti, salad'],
];
const EMPTY_MENU_LIST = [];

function buildDays(start, menu) {
  return weekDays(start).map((d) => {
    const key = dateKey(d);
    const existing = menu?.days?.find((day) => day.date === key);
    return {
      date: key,
      breakfast: existing?.breakfast || '',
      lunch: existing?.lunch || '',
      dinner: existing?.dinner || '',
      special: existing?.special || '',
    };
  });
}

export default function MenuPage() {
  const [weekStart, setWeekStart] = useState(dateKey(mondayOf()));
  const { data, loading, reload } = useApi('/menu');
  const [days, setDays] = useState([]);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const menus = data?.menus ?? EMPTY_MENU_LIST;
  const current = useMemo(() => menus.find((m) => m.weekStart === weekStart), [menus, weekStart]);

  useEffect(() => {
    setDays(buildDays(new Date(`${weekStart}T00:00:00`), current));
  }, [weekStart, current]);

  const shiftWeek = (delta) => setWeekStart(dateKey(addDays(new Date(`${weekStart}T00:00:00`), delta * 7)));

  const updateDay = (date, field, value) => {
    setDays((prev) => prev.map((d) => (d.date === date ? { ...d, [field]: value } : d)));
  };

  const copyMonday = () => {
    if (!days[0]) return;
    const first = days[0];
    setDays((prev) =>
      prev.map((d, i) =>
        i === 0
          ? d
          : {
              ...d,
              breakfast: first.breakfast,
              lunch: first.lunch,
              dinner: first.dinner,
              special: first.special,
            }
      )
    );
    toast.success('Monday’s menu applied to all days');
  };

  const save = async () => {
    if (!days.some((d) => d.breakfast || d.lunch || d.dinner))
      return toast.error('Add at least one meal for the week');
    setSaving(true);
    try {
      await api.post('/menu', { weekStart, days });
      toast.success('Menu published and members notified');
      reload();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not publish menu'));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await api.delete(`/menu/${confirm._id}`);
      toast.success('Menu deleted');
      setConfirm(null);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="animate-fadeUp">
      <PageHeader
        eyebrow="Operations"
        title="Food menu"
        subtitle="Publish a weekly menu. Members see it instantly and get a notification when it changes."
        actions={
          <Button variant="brand" icon={Save} loading={saving} onClick={save}>
            Publish & notify
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-card">
        <div className="flex items-center gap-1">
          <button type="button" className="icon-btn" onClick={() => shiftWeek(-1)} aria-label="Previous week">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="px-2 text-center">
            <div className="text-sm font-bold text-ink">
              Week of {formatDate(new Date(`${weekStart}T00:00:00`))}
            </div>
            <div className="text-[10px] text-slate-400">Monday to Sunday</div>
          </div>
          <button type="button" className="icon-btn" onClick={() => shiftWeek(1)} aria-label="Next week">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          {current && <Badge status="active">Published</Badge>}
          <Button
            size="sm"
            variant="ghost"
            icon={CalendarDays}
            onClick={() => setWeekStart(dateKey(mondayOf()))}
          >
            This week
          </Button>
          <Button size="sm" variant="ghost" icon={Copy} onClick={copyMonday}>
            Copy Monday
          </Button>
          {current && (
            <button
              type="button"
              className="icon-btn text-rose-500"
              onClick={() => setConfirm(current)}
              aria-label="Delete menu"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div className="grid gap-3 md:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-56" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {days.map((day, index) => {
            const isToday = day.date === dateKey(new Date());
            return (
              <div key={day.date} className={`card p-4 ${isToday ? 'ring-2 ring-brand-400/50' : ''}`}>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-ink">
                      {new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })}
                      {isToday && (
                        <span className="ml-2 rounded-full bg-brand-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-brand-600">
                          Today
                        </span>
                      )}
                    </h3>
                    <p className="text-[10px] text-slate-400">
                      {formatDate(new Date(`${day.date}T00:00:00`))}
                    </p>
                  </div>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-50 text-slate-400">
                    <ChefHat className="h-4 w-4" />
                  </span>
                </div>
                <div className="space-y-2.5">
                  {MEAL_FIELDS.map(([field, label, placeholder]) => (
                    <label key={field} className="block">
                      <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                        {label}
                      </span>
                      <textarea
                        rows={2}
                        value={day[field]}
                        onChange={(e) => updateDay(day.date, field, e.target.value)}
                        placeholder={placeholder}
                        className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs outline-none transition focus:border-brand-400 focus:bg-white focus:ring-2 focus:ring-brand-500/10"
                      />
                    </label>
                  ))}
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                      Special
                    </span>
                    <input
                      value={day.special}
                      onChange={(e) => updateDay(day.date, 'special', e.target.value)}
                      placeholder="Festival sweet, extra item…"
                      className="input-sm"
                    />
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="card mt-4 overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3">
          <h2 className="section-title">Published weeks</h2>
        </div>
        {!menus.length ? (
          <EmptyState
            icon={ChefHat}
            title="No published menus"
            description="Fill in this week’s menu above and publish it to your members."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {menus.map((m) => (
              <div key={m._id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Week of {formatDate(new Date(`${m.weekStart}T00:00:00`))}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {m.days.filter((d) => d.breakfast || d.lunch || d.dinner).length} days planned · updated{' '}
                    {formatDate(m.updatedAt)}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {m.weekStart === weekStart ? (
                    <Badge status="active">Editing</Badge>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => setWeekStart(m.weekStart)}>
                      Edit
                    </Button>
                  )}
                  <button
                    type="button"
                    className="icon-btn text-rose-500"
                    onClick={() => setConfirm(m)}
                    aria-label="Delete menu"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-[11px] leading-relaxed text-brand-800">
        <Megaphone className="mt-0.5 h-4 w-4 shrink-0" />
        Publishing sends an in-app and push notification to every active member. Re-publishing updates the
        existing week.
      </div>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={remove}
        loading={saving}
        title="Delete this week’s menu?"
        message={`The menu for the week of ${confirm?.weekStart} will be removed. Members will no longer see it.`}
        confirmLabel="Delete menu"
      />
    </div>
  );
}
