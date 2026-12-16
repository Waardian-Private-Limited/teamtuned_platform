'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { cx } from '@/theme/tokens';
import { formatDate } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { PageHead, Panel, Table, td } from '@/features/performance/components/ui';
import { TextFilter } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { num } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/dpr.api';
import { SitePicker } from '../commercial/parts';
import { PeriodPicker, useInsightsFilters } from '../insights/parts';
import { useDprSites, useFirstSite } from './parts';

/** The hindrance register: every hindrance of sent reports in a period, newest first, by site and reason. */
export function HindrancesPage() {
  const router = useRouter();
  const base = useQsBase();
  const fl = useInsightsFilters(['reason']);
  const reason = fl.url.reason || null;
  const { sites, settings, loading: sitesLoading, error: sitesError } = useDprSites();
  useFirstSite(sites, fl.siteId, (id) => fl.setSite(id));
  const list = useAsync(() => (fl.siteId && fl.valid ? api.hindrances({ site_id: fl.siteId, from: fl.from, to: fl.to, reason }) : Promise.resolve(null)), [fl.siteId, fl.from, fl.to, fl.valid, reason]);
  const items = list.data?.items || [];
  const hours = items.reduce((s, h) => s + (Number(h.hours) || 0), 0);
  const reasons = settings?.settings.hindrance_reasons || [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Hindrances" count={list.data ? items.length : undefined} subtitle={list.data ? `${num(hours, 1)} hours held in this period` : 'What held the work, from sent reports'}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0 lg:max-w-xl"><SitePicker sites={sites} value={fl.siteId} loading={sitesLoading} onChange={(id) => fl.setSite(id)} /></div>
          <PeriodPicker f={fl} />
        </div>
        {reasons.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <TextFilter label="Reason" allLabel="All reasons" value={reason} options={reasons.map((x) => ({ value: x, label: x }))} onChange={(v) => fl.setUrl({ reason: v })} />
          </div>
        )}
      </PageHead>

      {(sitesError || list.error) && <p className="text-sm text-[var(--tt-danger)]">{sitesError || list.error}</p>}

      <Panel>
        {(list.loading && !list.data) || (sitesLoading && !sites.length) ? <div className="p-2"><TableSkeleton rows={8} columns={6} /></div>
          : !sites.length ? <EmptyState compact title="No sites on the daily report" description="Put a site on it in BMS settings › Daily report." />
            : !items.length ? <EmptyState compact title="No hindrances" description={reason ? 'Nothing with this reason in this period.' : 'Nothing held the work in this period.'} />
              : (
                <div className={cx('min-h-0 flex-1 overflow-hidden', list.loading && 'opacity-70')}>
                  <Table minWidth={820} head={[{ label: 'Date', className: 'w-32' }, { label: 'Reason' }, { label: 'Who' }, { label: 'Hours', className: 'w-20 text-right' }, { label: 'Place' }, { label: 'Note' }]}>
                    {items.map((h, i) => (
                      <tr key={`${h.report_id}-${i}`} onClick={() => router.push(`${base}/dpr/${h.report_id}`)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                        <td className={cx(td, 'whitespace-nowrap font-semibold')}>{formatDate(h.date)}</td>
                        <td className={td}>{h.reason}</td>
                        <td className={td}>{h.party || '—'}</td>
                        <td className={cx(td, 'text-right tabular-nums')}>{h.hours === null ? '—' : num(h.hours, 1)}</td>
                        <td className={td}>{h.place || 'Whole site'}</td>
                        <td className={cx(td, 'text-fg-muted')}>{h.note || ''}</td>
                      </tr>
                    ))}
                  </Table>
                </div>
              )}
      </Panel>
    </div>
  );
}
