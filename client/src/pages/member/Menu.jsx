import { useEffect, useMemo, useState } from 'react';
import { ChefHat, ChevronLeft, ChevronRight, Moon, Sparkles, Sun, Sunrise } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { addDays, dateKey, formatDate, weekDays } from '../../lib/utils';
import { EmptyState, Skeleton } from '../../components/ui';

const EMPTY_MENU_LIST = [];

export default function MemberMenu() {
  const { data, loading } = useApi('/menu');
  const menus = data?.menus ?? EMPTY_MENU_LIST;
  const [weekStart, setWeekStart] = useState(null);
  const today = dateKey(new Date());

  useEffect(() => {
    if (!weekStart && data) setWeekStart(data.weekStart || menus[0]?.weekStart || dateKey(new Date()));
  }, [data, menus, weekStart]);

  const selected = useMemo(() => menus.find((m) => m.weekStart === weekStart), [menus, weekStart]);
  const days = useMemo(() => {
    if (!weekStart) return [];
    return weekDays(new Date(`${weekStart}T00:00:00`)).map((d) => {
      const key = dateKey(d);
      const day = selected?.days?.find((x) => x.date === key);
      return { date: key, ...(day || { breakfast: '', lunch: '', dinner: '', special: '' }) };
    });
  }, [weekStart, selected]);

  const index = menus.findIndex((m) => m.weekStart === weekStart);
  const shift = (delta) => {
    if (!selected) {
      setWeekStart(dateKey(weekStart ? addDays(new Date(`${weekStart}T00:00:00`), delta * 7) : new Date()));
      return;
    }
    const target = menus[index + delta];
    if (target) setWeekStart(target.weekStart);
  };

  return (
    <div className="animate-fadeUp space-y-4">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight text-ink">Food menu</h1>
        <p className="text-xs text-slate-500">What’s cooking this week</p>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200/80 bg-white px-2 py-2 shadow-card">
        <button
          type="button"
          className="icon-btn"
          onClick={() => shift(-1)}
          disabled={!menus.length || index === 0}
          aria-label="Previous week"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <div className="text-center">
          <div className="text-sm font-bold text-ink">
            {weekStart ? `Week of ${formatDate(new Date(`${weekStart}T00:00:00`))}` : 'Select a week'}
          </div>
          <div className="text-[10px] text-slate-400">
            {selected ? 'Published menu' : 'Not published yet'}
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => shift(1)}
          disabled={!menus.length || index === menus.length - 1 || index === -1}
          aria-label="Next week"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {loading && !data ? (
        <div className="space-y-2">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-32" />
          ))}
        </div>
      ) : !menus.length ? (
        <div className="card">
          <EmptyState
            icon={ChefHat}
            title="Menu not published"
            description="Your mess owner hasn’t published this week’s menu yet. Check back soon."
          />
        </div>
      ) : (
        <div className="space-y-2.5">
          {days.map((day) => {
            const isToday = day.date === today;
            const hasMeals = day.breakfast || day.lunch || day.dinner;
            return (
              <div
                key={day.date}
                className={`overflow-hidden rounded-2xl border bg-white shadow-card ${isToday ? 'border-brand-300 ring-2 ring-brand-100' : 'border-slate-200/80'}`}
              >
                <div
                  className={`flex items-center justify-between px-4 py-2.5 ${isToday ? 'bg-brand-50/80' : 'bg-slate-50/70'}`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-extrabold uppercase tracking-wide ${isToday ? 'text-brand-700' : 'text-slate-600'}`}
                    >
                      {new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'long' })}
                    </span>
                    {isToday && (
                      <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                        Today
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-400">
                    {formatDate(new Date(`${day.date}T00:00:00`))}
                  </span>
                </div>
                {!hasMeals ? (
                  <p className="px-4 py-3 text-[11px] italic text-slate-400">No meals planned</p>
                ) : (
                  <div className="divide-y divide-slate-50">
                    {[
                      ['breakfast', 'Breakfast', Sunrise, 'text-amber-500'],
                      ['lunch', 'Lunch', Sun, 'text-brand-500'],
                      ['dinner', 'Dinner', Moon, 'text-indigo-500'],
                    ].map(([key, label, Icon, color]) =>
                      day[key] ? (
                        <div key={key} className="flex items-start gap-3 px-4 py-2.5">
                          <Icon className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${color}`} />
                          <div>
                            <div className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                              {label}
                            </div>
                            <p className="text-xs leading-relaxed text-slate-700">{day[key]}</p>
                          </div>
                        </div>
                      ) : null
                    )}
                    {day.special && (
                      <div className="flex items-center gap-1.5 bg-amber-50/60 px-4 py-2 text-[11px] font-semibold text-amber-800">
                        <Sparkles className="h-3.5 w-3.5" /> {day.special}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!!menus.length && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {menus.map((m) => (
            <button
              key={m._id}
              type="button"
              onClick={() => setWeekStart(m.weekStart)}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-semibold transition ${
                m.weekStart === weekStart
                  ? 'border-brand-600 bg-brand-600 text-white'
                  : 'border-slate-200 bg-white text-slate-500'
              }`}
            >
              {formatDate(new Date(`${m.weekStart}T00:00:00`))}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
