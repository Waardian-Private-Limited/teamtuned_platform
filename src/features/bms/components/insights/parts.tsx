'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, daysBetween, orgToday, useOrgTimezone } from '@/lib/datetime';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { inputCls } from '@/features/quality-safety/components/parts';
import { MAX_PERIOD_DAYS, PERIOD_CHOICES, type PeriodChoice } from '../../constants/insights.constants';
import { useUrlState } from '../commercial/parts';
import { PickOne } from '../ui';

// Pieces shared by the BMS dashboard and party scorecards: site and period kept in the address bar, small number
// tiles, plain bars. Monochrome only: a weak number is bold or a dark chip, never a colour.

type BaseKey = 'site' | 'period' | 'from' | 'to';

/**
 * Site and period from the address bar. Last 7 / 30 / 90 days end today (org date); "Pick dates" keeps from and to.
 * `valid` is false while the dates are wrong (then nothing is asked of the server).
 */
export function useInsightsFilters<E extends string = never>(extra: E[] = []) {
  const tz = useOrgTimezone();
  const today = orgToday(tz);
  const [url, setUrl] = useUrlState<BaseKey | E>(['site', 'period', 'from', 'to', ...extra]);
  const siteId = Number(url.site) || null;
  const choice: PeriodChoice = PERIOD_CHOICES.some((c) => c.value === url.period) ? (url.period as PeriodChoice) : '30';
  const presetFrom = (n: number) => addDays(today, -(n - 1));
  const from = choice === 'dates' ? url.from || presetFrom(30) : presetFrom(Number(choice));
  const to = choice === 'dates' ? url.to || today : today;

  const errors: { from?: string; to?: string } = {};
  if (choice === 'dates') {
    if (!url.from) errors.from = 'Pick the start';
    if (!url.to) errors.to = 'Pick the end';
    if (!errors.from && !errors.to) {
      if (from > to) errors.from = 'The start is after the end';
      else if (daysBetween(from, to) + 1 > MAX_PERIOD_DAYS) errors.to = 'Pick one year or less';
    }
  }

  const setChoice = (v: PeriodChoice) => {
    // Pick dates starts from the period on screen, so the boxes are never empty.
    if (v === 'dates') setUrl({ period: v, from, to } as Partial<Record<BaseKey | E, string>>);
    else setUrl({ period: v === '30' ? null : v, from: null, to: null } as Partial<Record<BaseKey | E, string | null>>);
  };

  return {
    url, setUrl, siteId, today, choice, from, to, errors,
    valid: !errors.from && !errors.to,
    setSite: (id: number | null) => setUrl({ site: id } as Partial<Record<BaseKey | E, number | null>>),
    setChoice,
    setFrom: (v: string) => setUrl({ from: v || null } as Partial<Record<BaseKey | E, string | null>>),
    setTo: (v: string) => setUrl({ to: v || null } as Partial<Record<BaseKey | E, string | null>>),
  };
}

type Filters = ReturnType<typeof useInsightsFilters<string>>;

/** "All my sites" or one site. Hidden when the person has one site or none. */
export function SiteFilter({ sites, value, onChange, loading }: {
  sites: { id: number; name: string }[]; value: number | null; onChange: (id: number | null) => void; loading?: boolean;
}) {
  if (loading && !sites.length) return <div className="h-9 w-40 animate-pulse rounded-lg bg-bg-subtle" />;
  if (sites.length <= 1) return null;
  return <SearchableFilterDropdown label="Site" allLabel="All my sites" value={value} options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={onChange} />;
}

/** Last 7 / 30 / 90 days, or from–to. Wrong dates: red border with the message under the box. */
export function PeriodPicker({ f }: { f: Pick<Filters, 'choice' | 'setChoice' | 'from' | 'to' | 'setFrom' | 'setTo' | 'errors' | 'today'> }) {
  return (
    <div className="flex flex-col gap-2">
      <PickOne<PeriodChoice> label="Period" value={f.choice} options={PERIOD_CHOICES} onChange={f.setChoice} />
      {f.choice === 'dates' && (
        <div className="flex flex-wrap items-start gap-2">
          <DateBox label="From" value={f.from} max={f.to || undefined} error={f.errors.from} onChange={f.setFrom} />
          <DateBox label="To" value={f.to} min={f.from || undefined} max={f.today} error={f.errors.to} onChange={f.setTo} />
        </div>
      )}
    </div>
  );
}

function DateBox({ label, value, onChange, error, min, max }: { label: string; value: string; onChange: (v: string) => void; error?: string; min?: string; max?: string }) {
  return (
    <label className="block w-44">
      <span className="mb-1 block text-[11px] font-semibold text-fg-muted">{label}</span>
      <input type="date" value={value} min={min} max={max} aria-label={label} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value)} className={inputCls(error)} />
      {error && <span role="alert" className="mt-1 block text-xs font-medium text-[var(--tt-danger)]">{error}</span>}
    </label>
  );
}

/** A section box: title, a short note, an optional "Open" link to the register, then the body. */
export function Section({ title, note, href, linkLabel = 'Open', children, className }: {
  title: string; note?: React.ReactNode; href?: string; linkLabel?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cx('flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4', className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold text-fg">{title}{note && <span className="font-normal text-fg-muted"> · {note}</span>}</h2>
        {href && <Link href={href} className="inline-flex items-center gap-0.5 text-xs font-semibold text-fg underline-offset-2 hover:underline">{linkLabel}<ChevronRight className="h-3.5 w-3.5" /></Link>}
      </div>
      {children}
    </section>
  );
}

/** A small number tile. `weak`: a dark chip round the number. `href`: the tile opens the register. */
export function Stat({ label, value, sub, weak, href }: { label: string; value: React.ReactNode; sub?: React.ReactNode; weak?: boolean; href?: string }) {
  const body = (
    <>
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{label}</p>
      <p className="mt-1.5 text-lg font-extrabold leading-none tabular-nums text-fg sm:text-xl">
        <WeakMark weak={weak}>{value}</WeakMark>
      </p>
      {sub && <p className="mt-1 truncate text-[11px] text-fg-muted">{sub}</p>}
    </>
  );
  const cls = 'block min-w-0 rounded-lg border border-line bg-surface p-2.5 text-left sm:p-3';
  return href ? <Link href={href} className={cx(cls, 'transition-colors hover:bg-bg-subtle')}>{body}</Link> : <div className={cls}>{body}</div>;
}

/** A weak number on a dark chip; otherwise as is. */
export function WeakMark({ weak, children }: { weak?: boolean; children: React.ReactNode }) {
  if (!weak) return <>{children}</>;
  return <span className="inline-flex items-center rounded-md bg-fg px-1.5 py-0.5 font-bold text-[var(--tt-on-primary)]">{children}</span>;
}

/** A thin ink bar for a %. */
export function PctBar({ pct }: { pct: number | null }) {
  const w = Math.max(0, Math.min(100, pct ?? 0));
  return <div className="h-2 w-full overflow-hidden rounded-full bg-bg-subtle" aria-hidden><div className="h-full rounded-full bg-fg" style={{ width: `${w}%` }} /></div>;
}

/** Grey shades for the buckets of an ageing bar, light (newest) to ink (oldest). */
const AGE_SHADES = [22, 45, 70, 100];
const shadeOf = (i: number) => (AGE_SHADES[i] === 100 ? 'var(--tt-fg)' : `color-mix(in srgb, var(--tt-fg) ${AGE_SHADES[i]}%, var(--tt-surface))`);

/** One stacked bar of age buckets (newest light, oldest ink), with the counts named under it. */
export function AgeingBar({ buckets, format = (n: number) => String(n) }: { buckets: { label: string; value: number }[]; format?: (n: number) => string }) {
  const total = buckets.reduce((s, b) => s + (b.value || 0), 0);
  return (
    <div className="space-y-1.5">
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-bg-subtle" aria-hidden>
        {total > 0 && buckets.map((b, i) => <div key={b.label} className="h-full" style={{ width: `${((b.value || 0) / total) * 100}%`, background: shadeOf(i) }} />)}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-fg-muted">
        {buckets.map((b, i) => (
          <li key={b.label} className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full border border-line" style={{ background: shadeOf(i) }} />
            {b.label} <span className={cx('tabular-nums', i === buckets.length - 1 && b.value > 0 ? 'font-bold text-fg' : 'text-fg')}>{format(b.value || 0)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A short list of names with counts and a bar each (top waiting by contractor or place). */
export function CountList({ title, rows, empty = 'None' }: { title: string; rows: { name: string; count: number }[]; empty?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div className="min-w-0">
      <p className="mb-1.5 text-xs font-semibold text-fg">{title}</p>
      {rows.length ? (
        <ul className="space-y-1.5">
          {rows.map((r) => (
            <li key={r.name} className="grid grid-cols-[minmax(0,1fr)_5rem_2rem] items-center gap-2">
              <span className="truncate text-xs text-fg" title={r.name}>{r.name}</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-bg-subtle" aria-hidden><div className="h-full rounded-full bg-fg/70" style={{ width: `${(r.count / max) * 100}%` }} /></div>
              <span className="text-right text-xs font-semibold tabular-nums text-fg">{r.count}</span>
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-fg-muted">{empty}</p>}
    </div>
  );
}
