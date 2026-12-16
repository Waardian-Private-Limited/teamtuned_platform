'use client';

import React from 'react';
import Link from 'next/link';
import { formatDate } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { PageHead } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { num } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/dpr.api';
import { SitePicker } from '../commercial/parts';
import { PeriodPicker, Section, Stat, useInsightsFilters } from '../insights/parts';
import { MiniTable, qty, useDprSites, useFirstSite } from './parts';

/** Totals of sent and approved reports over a period: days filed, missing days, rain, pours, labour, work, machines, hindrances. */
export function SummaryPage() {
  const base = useQsBase();
  const fl = useInsightsFilters();
  const { sites, loading: sitesLoading, error: sitesError } = useDprSites();
  useFirstSite(sites, fl.siteId, (id) => fl.setSite(id));
  const s = useAsync(() => (fl.siteId && fl.valid ? api.summary({ site_id: fl.siteId, from: fl.from, to: fl.to }) : Promise.resolve(null)), [fl.siteId, fl.from, fl.to, fl.valid]);
  const d = s.data;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Daily report summary" subtitle="Sent and approved reports only">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 lg:max-w-xl"><SitePicker sites={sites} value={fl.siteId} loading={sitesLoading} onChange={(id) => fl.setSite(id)} /></div>
          <PeriodPicker f={fl} />
        </div>
      </PageHead>

      {(sitesError || s.error) && <p className="text-sm text-[var(--tt-danger)]">{sitesError || s.error}</p>}
      {!sitesLoading && !sites.length && (
        <div className="rounded-xl border border-line bg-surface"><EmptyState title="No sites on the daily report" description="Put a site on it in BMS settings › Daily report." compact /></div>
      )}

      {s.loading && !d && fl.siteId ? <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-lg bg-bg-subtle" />)}</div> : d && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            <Stat label="Days filed" value={`${d.filed} / ${d.days}`} sub="filed / due" weak={d.filed < d.days} />
            <Stat label="Missing" value={d.missing.length} weak={d.missing.length > 0} />
            <Stat label="Rain" value={`${d.rain_days} days`} sub={`${num(d.rain_hours, 1)} hours`} />
            <Stat label="Pours" value={d.pours} />
            <Stat label="Concrete" value={`${num(d.m3, 2)} m³`} />
            <Stat label="Average labour" value={d.avg_labour ?? '—'} sub="a day" />
          </div>

          {d.missing.length > 0 && (
            <Section title="Missing days" note={d.missing.length}>
              <ul className="flex flex-wrap gap-1.5">
                {d.missing.map((day) => (
                  <li key={day}>
                    <Link href={`${base}/dpr?site=${fl.siteId}&month=${day.slice(0, 7)}&day=${day}`}
                      className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-xs font-semibold text-[var(--tt-danger)] hover:bg-bg-subtle">{formatDate(day, 'weekday')}</Link>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          <div className="grid gap-3 lg:grid-cols-2">
            <Section title="Work done" note="per work">
              {d.work.length ? <MiniTable head={['Work', 'Quantity', 'Days']} rows={d.work.map((w) => [w.activity, qty(w.quantity, w.unit), w.days])} /> : <p className="text-xs text-fg-muted">None</p>}
            </Section>
            <Section title="Machinery" note="hours × count">
              {d.machinery.length ? <MiniTable head={['Machine', 'Hours', 'Days', 'Most at once', 'Idle days']} rows={d.machinery.map((m) => [m.name, num(m.hours, 1), m.days, m.max_count, m.idle_days])} /> : <p className="text-xs text-fg-muted">None</p>}
            </Section>
            <Section title="Hindrances" note="by reason" href={`${base}/dpr/hindrances?site=${fl.siteId}${fl.choice === 'dates' ? `&period=dates&from=${fl.from}&to=${fl.to}` : fl.choice !== '30' ? `&period=${fl.choice}` : ''}`} linkLabel="Register">
              {d.hindrances.length ? <MiniTable head={['Reason', 'Times', 'Hours']} rows={d.hindrances.map((h) => [h.reason, h.times, num(h.hours, 1)])} /> : <p className="text-xs text-fg-muted">None</p>}
            </Section>
            <Section title="Hindrance hours" note="by party">
              {d.hindrance_hours_by_party.length ? <MiniTable head={['Party', 'Hours']} rows={d.hindrance_hours_by_party.map((p) => [p.party || 'Unknown party', num(p.hours, 1)])} /> : <p className="text-xs text-fg-muted">None</p>}
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
