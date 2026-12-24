import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Inbox } from 'lucide-react';
import { Badge, EmptyState, Skeleton } from '../../components/ui';
import { cn, compactNumber, money, prettyStatus, statusTone } from '../../lib/utils';

export const CHART_COLORS = ['#f97316', '#0d9488', '#0e1726', '#f59e0b', '#6366f1', '#ec4899'];

export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export function Panel({ title, subtitle, actions, children, className, bodyClass }) {
  return (
    <section className={cn('card overflow-hidden', className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            {title && <h2 className="section-title">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function SbBadge({ status, children, className }) {
  return (
    <Badge tone={statusTone(status)} className={className}>
      {children || prettyStatus(status)}
    </Badge>
  );
}

export function Pager({ pagination, onPage, className }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div
      className={cn('flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3', className)}
    >
      <p className="text-[11px] text-slate-500">
        Page <span className="font-semibold text-ink">{pagination.page}</span> of {pagination.pages} ·{' '}
        {compactNumber(pagination.total)} records
      </p>
      <div className="flex gap-1.5">
        <button
          type="button"
          className="icon-btn h-8 w-8"
          disabled={pagination.page <= 1}
          onClick={() => onPage(pagination.page - 1)}
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          className="icon-btn h-8 w-8"
          disabled={pagination.page >= pagination.pages}
          onClick={() => onPage(pagination.page + 1)}
          aria-label="Next page"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function LoadingRows({ rows = 5, cols = 5 }) {
  return (
    <div className="divide-y divide-slate-100">
      {Array.from({ length: rows }).map((_, row) => (
        <div
          key={row}
          className="grid items-center gap-3 px-5 py-4"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
        >
          {Array.from({ length: cols }).map((__, col) => (
            <Skeleton key={col} className={cn('h-4', col === cols - 1 ? 'w-2/3' : 'w-4/5')} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function NoRows({
  title = 'Nothing matches these filters',
  description = 'Try a different search or reset the filters.',
}) {
  return <EmptyState icon={Inbox} title={title} description={description} />;
}

export function ChartTip({ active, payload, label, currency = 'INR' }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-lift">
      <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">{label}</p>
      {payload.map((entry) => (
        <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-4 text-xs">
          <span className="flex items-center gap-1.5 text-slate-500">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name}
          </span>
          <span className="font-bold text-ink">
            {entry.dataKey === 'owners' || entry.dataKey === 'members' || entry.dataKey === 'messes'
              ? compactNumber(entry.value)
              : money(entry.value, currency)}
          </span>
        </div>
      ))}
    </div>
  );
}

export function MetricMini({ label, value, hint, className }) {
  return (
    <div className={cn('rounded-2xl border border-slate-200/80 bg-white p-4', className)}>
      <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-slate-400">{label}</p>
      <p className="mt-1.5 text-xl font-extrabold tracking-tight text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

export function Progress({ value = 0, tone = 'brand' }) {
  const colors = {
    brand: 'bg-brand-500',
    green: 'bg-emerald-500',
    blue: 'bg-teal-500',
    amber: 'bg-amber-500',
  };
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <div
        className={cn('h-full rounded-full', colors[tone] || colors.brand)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <div>
      <p className="label">{label}</p>
      {children}
      {hint && <p className="mt-1 text-[11px] text-slate-400">{hint}</p>}
    </div>
  );
}

export function humanizeAction(action = '') {
  return action.replace(/[._]/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}
