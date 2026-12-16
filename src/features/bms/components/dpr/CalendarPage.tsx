'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PenLine } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDate, orgMonth, orgToday, useOrgTimezone } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, btnClass, PageHead } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as api from '../../api/dpr.api';
import type { DayState, DprCalendar } from '../../api/dpr.api';
import { DAY_STATE_LABEL, WEEKDAYS } from '../../constants/dpr.constants';
import { SitePicker, useUrlState } from '../commercial/parts';
import { DayChip, MonthPicker, useDprSites, useFirstSite } from './parts';

type Day = DprCalendar['days'][number];

/** Where a day opens: its report, or the form (a draft goes to the form when the person fills). Null: nothing to open. */
export function dayHref(base: string, siteId: number, d: Day, canFill: boolean): string | null {
  const form = `${base}/dpr/fill?site=${siteId}&date=${d.date}`;
  if (d.state === 'draft') return canFill ? form : d.id ? `${base}/dpr/${d.id}` : null;
  if (d.id) return `${base}/dpr/${d.id}`;
  if (d.state === 'missing') return canFill ? form : null;
  return null;
}

const COUNTED: DayState[] = ['approved', 'submitted', 'draft', 'missing', 'archived'];

/**
 * The daily report calendar: one site, one month, each day's state as a chip. A day opens its report or the form.
 * `day` in the address (from a reminder) marks that day and offers to open it.
 */
export function CalendarPage() {
  const router = useRouter();
  const base = useQsBase();
  const tz = useOrgTimezone();
  const today = orgToday(tz);
  const [url, setUrl] = useUrlState(['site', 'month', 'day']);
  const siteId = Number(url.site) || null;
  const month = url.month && /^\d{4}-\d{2}$/.test(url.month) ? url.month : orgMonth(tz);
  const { sites, loading: sitesLoading, error: sitesError } = useDprSites();
  useFirstSite(sites, siteId, (id) => setUrl({ site: id }));

  const cal = useAsync(() => (siteId ? api.calendar(siteId, month) : Promise.resolve(null)), [siteId, month]);
  const c = cal.data && cal.data.site.id === siteId ? cal.data : null;
  const canFill = Boolean(c?.can.fill);

  const first = new Date(`${month}-01T00:00:00Z`).getUTCDay();
  const lead = (first + 6) % 7;
  const counts = Object.fromEntries(COUNTED.map((s) => [s, (c?.days || []).filter((d) => d.state === s).length])) as Record<DayState, number>;
  const picked = url.day && c ? c.days.find((d) => d.date === url.day) || null : null;
  const pickedHref = picked && siteId ? dayHref(base, siteId, picked, canFill) : null;
  const todayOpen = c && siteId && c.active && month === today.slice(0, 7) ? c.days.find((d) => d.date === today) : null;
  const todayHref = todayOpen && siteId ? dayHref(base, siteId, todayOpen, canFill) : null;

  if (!sitesLoading && !sitesError && !sites.length) {
    return (
      <div className="flex flex-col gap-3">
        <PageHead title="Daily report" subtitle="One report per site per day" />
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No sites on the daily report"
            description="The BMS setup person puts a site on the daily report in BMS settings › Daily report." />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Daily report" subtitle={c?.starts_on ? `${c.site.name} · on the daily report from ${formatDate(c.starts_on)}${c.active ? '' : ' · switched off'}` : 'One report per site per day'}
        actions={todayHref && canFill ? <Link href={todayHref} className={cx(btnClass('primary'), 'h-10 px-4')}><PenLine className="h-3.5 w-3.5" />{todayOpen?.state === 'missing' ? 'Fill today' : 'Open today'}</Link> : undefined}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 lg:max-w-xl"><SitePicker sites={sites} value={siteId} loading={sitesLoading} onChange={(id) => setUrl({ site: id, day: null })} /></div>
          <MonthPicker value={month} max={today.slice(0, 7)} onChange={(m) => setUrl({ month: m === orgMonth(tz) ? null : m, day: null })} />
        </div>
      </PageHead>

      {(sitesError || cal.error) && <p className="text-sm text-[var(--tt-danger)]">{sitesError || cal.error}</p>}

      {picked && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-fg bg-surface p-3">
          <p className="text-sm font-semibold text-fg">{formatDate(picked.date, 'long')}</p>
          <DayChip state={picked.state} />
          {!DAY_STATE_LABEL[picked.state] && <span className="text-xs text-fg-muted">{picked.state === 'future' ? 'Not yet' : 'Before the start date'}</span>}
          <span className="ml-auto flex items-center gap-2">
            {pickedHref && <Link href={pickedHref} className={cx(btnClass('primary'), 'h-10 px-4')}>{picked.id && picked.state !== 'draft' ? 'Open report' : 'Fill report'}</Link>}
            <Btn variant="ghost" onClick={() => setUrl({ day: null })}>Close</Btn>
          </span>
        </div>
      )}

      <section className="rounded-xl border border-line bg-surface p-2 sm:p-3">
        {c && (
          <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1.5 px-1 text-xs text-fg-muted">
            {COUNTED.filter((s) => counts[s] > 0).map((s) => (
              <li key={s} className="inline-flex items-center gap-1.5"><DayChip state={s} /><span className="font-semibold tabular-nums text-fg">{counts[s]}</span></li>
            ))}
            {!COUNTED.some((s) => counts[s] > 0) && <li>Nothing in this month.</li>}
          </ul>
        )}
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5" role="grid" aria-label="Days of the month">
          {WEEKDAYS.map((w) => <div key={w} className="px-1 pb-1 text-center text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{w}</div>)}
          {Array.from({ length: lead }).map((_, i) => <div key={`lead-${i}`} />)}
          {cal.loading && !c ? Array.from({ length: 30 }).map((_, i) => <div key={`sk-${i}`} className="h-16 animate-pulse rounded-lg bg-bg-subtle sm:h-20" />)
            : (c?.days || []).map((d) => {
              const href = siteId ? dayHref(base, siteId, d, canFill) : null;
              const isToday = d.date === today;
              const isPicked = d.date === url.day;
              const body = (
                <>
                  <span className={cx('text-xs tabular-nums sm:text-sm', isToday ? 'font-extrabold text-fg' : 'font-semibold text-fg-muted')}>{Number(d.date.slice(8))}</span>
                  <DayChip state={d.state} />
                </>
              );
              const cls = cx('flex h-16 flex-col items-start justify-between rounded-lg border p-1.5 text-left sm:h-20 sm:p-2',
                isPicked ? 'border-fg ring-1 ring-fg' : isToday ? 'border-fg/60' : 'border-line',
                d.state === 'future' || d.state === 'not_started' ? 'bg-bg-subtle/40' : 'bg-surface');
              return href ? (
                <button key={d.date} type="button" role="gridcell" aria-label={`${formatDate(d.date, 'long')}: ${DAY_STATE_LABEL[d.state] || 'nothing'}`}
                  onClick={() => router.push(href)} className={cx(cls, 'transition-colors hover:bg-bg-subtle')}>{body}</button>
              ) : <div key={d.date} role="gridcell" aria-label={`${formatDate(d.date, 'long')}: ${DAY_STATE_LABEL[d.state] || 'nothing'}`} className={cls}>{body}</div>;
            })}
        </div>
      </section>
    </div>
  );
}
