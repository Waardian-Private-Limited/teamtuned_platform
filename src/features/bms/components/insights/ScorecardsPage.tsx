'use client';

import React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, RotateCw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import RouteGuard from '@/components/auth/RouteGuard';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, td, th } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { num, shortDate } from '@/features/quality-safety/utils/qs.utils';
import { useBmsSites } from '../../hooks/useBmsSites';
import * as api from '../../api/insights.api';
import type { PartyScore } from '../../api/insights.api';
import type { PartyTag } from '../../api/parties.api';
import { inr, pctText } from '../../constants/commercial.constants';
import { SCORECARD_PERMS, WEAK_FTR_PCT } from '../../constants/insights.constants';
import { TAG_SHORT } from '../PartiesTab';
import { PickOne } from '../ui';
import { PeriodPicker, SiteFilter, useInsightsFilters, WeakMark } from './parts';

type TagChoice = 'all' | PartyTag;
const TAGS: PartyTag[] = ['contractor', 'supplier', 'consultant', 'lab', 'customer'];
const TAG_CHOICES: { value: TagChoice; label: string }[] = [{ value: 'all', label: 'All' }, ...TAGS.map((t) => ({ value: t, label: TAG_SHORT[t] }))];

type SortKey = keyof Pick<PartyScore, 'name' | 'inspections' | 'approved' | 'first_time_right_pct' | 'sent_back' | 'avg_hours_to_approve'
  | 'ncr' | 'ncr_open' | 'ncr_overdue' | 'ncr_avg_close_days' | 'snags' | 'observations' | 'safety_ncrs' | 'incidents' | 'recoveries'>;

interface Col {
  key: SortKey;
  label: string;
  /** Shown only when this is true. */
  show?: (can: api.InsightsCan, hasRecoveries: boolean) => boolean;
  cell: (p: PartyScore) => React.ReactNode;
  /** Text column (left aligned). */
  text?: boolean;
}

const weakFtr = (p: PartyScore) => p.first_time_right_pct !== null && p.first_time_right_pct < WEAK_FTR_PCT;

const COLS: Col[] = [
  {
    key: 'name', label: 'Party', text: true,
    cell: (p) => (
      <div className="min-w-0">
        <span className="block max-w-[16rem] truncate font-semibold" title={p.name}>{p.name}</span>
        {p.tags.length > 0 && <span className="block truncate text-[11px] text-fg-muted">{p.tags.map((t) => TAG_SHORT[t] || t).join(' · ')}</span>}
      </div>
    ),
  },
  { key: 'inspections', label: 'Inspections', cell: (p) => p.inspections },
  { key: 'approved', label: 'Approved', cell: (p) => p.approved },
  { key: 'first_time_right_pct', label: 'First time right', cell: (p) => <WeakMark weak={weakFtr(p)}>{pctText(p.first_time_right_pct)}</WeakMark> },
  { key: 'sent_back', label: 'Sent back', cell: (p) => p.sent_back },
  { key: 'avg_hours_to_approve', label: 'Hours to approve', cell: (p) => (p.avg_hours_to_approve === null ? '—' : num(p.avg_hours_to_approve)) },
  { key: 'ncr', label: 'NCR', show: (c) => c.quality, cell: (p) => p.ncr },
  { key: 'ncr_open', label: 'NCR open', show: (c) => c.quality, cell: (p) => p.ncr_open },
  { key: 'ncr_overdue', label: 'NCR overdue', show: (c) => c.quality, cell: (p) => <WeakMark weak={p.ncr_overdue > 0}>{p.ncr_overdue}</WeakMark> },
  { key: 'ncr_avg_close_days', label: 'Days to close NCR', show: (c) => c.quality, cell: (p) => (p.ncr_avg_close_days === null ? '—' : num(p.ncr_avg_close_days)) },
  { key: 'snags', label: 'Snags', show: (c) => c.quality, cell: (p) => p.snags },
  { key: 'observations', label: 'Safety obs.', show: (c) => c.safety, cell: (p) => p.observations },
  { key: 'safety_ncrs', label: 'Safety NCR', show: (c) => c.safety, cell: (p) => p.safety_ncrs },
  { key: 'incidents', label: 'Incidents', show: (c) => c.safety, cell: (p) => p.incidents },
  { key: 'recoveries', label: 'Recoveries', show: (_c, has) => has, cell: (p) => (p.recoveries === undefined ? '—' : inr(p.recoveries)) },
];

/** Sorts a copy: numbers and names; empty values always last. */
function sorted(rows: PartyScore[], key: SortKey, dir: 'asc' | 'desc'): PartyScore[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    const xe = x === null || x === undefined;
    const ye = y === null || y === undefined;
    if (xe || ye) return xe && ye ? 0 : xe ? 1 : -1;
    if (typeof x === 'string' || typeof y === 'string') return sign * String(x).localeCompare(String(y));
    return sign * ((x as number) - (y as number)) || a.name.localeCompare(b.name);
  });
}

function SortHead({ col, sortKey, dir, onSort }: { col: Col; sortKey: SortKey; dir: 'asc' | 'desc'; onSort: (k: SortKey) => void }) {
  const on = col.key === sortKey;
  const Icon = on ? (dir === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <th className={cx(th, !col.text && 'text-right', col.text && 'sticky left-0 z-20 bg-bg-subtle')} aria-sort={on ? (dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => onSort(col.key)} className={cx('inline-flex items-center gap-1 whitespace-nowrap uppercase tracking-wider hover:text-fg', on && 'text-fg')}>
        {col.label}<Icon className={cx('h-3 w-3', !on && 'opacity-50')} />
      </button>
    </th>
  );
}

function ScorecardsInner() {
  const f = useInsightsFilters(['tag']);
  const tag = (TAGS.includes(f.url.tag as PartyTag) ? f.url.tag : null) as PartyTag | null;
  const meta = useBmsSites();
  const sites = meta.data?.sites || [];
  const res = useAsync(() => api.scorecards({ site_id: f.siteId, from: f.from, to: f.to, tag }), [f.siteId, f.from, f.to, tag], f.valid);
  const d = res.data;

  const [sortKey, setSortKey] = React.useState<SortKey>('inspections');
  const [dir, setDir] = React.useState<'asc' | 'desc'>('desc');
  const onSort = (k: SortKey) => {
    if (k === sortKey) setDir(dir === 'asc' ? 'desc' : 'asc');
    else { setSortKey(k); setDir(k === 'name' ? 'asc' : 'desc'); }
  };

  const parties = d?.parties || [];
  const hasRecoveries = parties.some((p) => p.recoveries !== undefined && p.recoveries !== null);
  const cols = d ? COLS.filter((c) => !c.show || c.show(d.can, hasRecoveries)) : [];
  const rows = React.useMemo(() => sorted(parties, sortKey, dir), [parties, sortKey, dir]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-6">
      <PageHead title="Party scorecards" count={d ? parties.length : undefined}
        subtitle={d ? `Inspections raised and records issued, ${shortDate(d.period.from)} to ${shortDate(d.period.to)}` : 'How each contractor and supplier is doing'}
        actions={<Btn variant="secondary" icon={RotateCw} loading={res.loading} disabled={!f.valid} onClick={() => void res.refetch()}>Refresh</Btn>}>
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        <div className="flex flex-wrap items-start gap-3">
          <SiteFilter sites={sites} value={f.siteId} loading={meta.loading} onChange={f.setSite} />
          <PeriodPicker f={f} />
        </div>
        <div>
          <p className="mb-1.5 text-[11px] font-semibold text-fg-muted">Party type</p>
          <PickOne<TagChoice> label="Party type" value={tag ?? 'all'} options={TAG_CHOICES} onChange={(v) => f.setUrl({ tag: v === 'all' ? null : v })} />
        </div>
      </PageHead>

      {res.error && <p className="px-1 text-sm text-[var(--tt-danger)]">{res.error}</p>}
      <Panel className={cx('min-h-0 flex-1 overflow-hidden', res.loading && d && 'opacity-70')}>
        {!d && res.loading ? <TableSkeleton rows={8} columns={8} /> : !d ? null : !rows.length ? (
          <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="No parties in this period"
            description="Parties show here once they have inspections or records in the period. Pick a longer period." />
        ) : (
          <div className="h-full overflow-auto tt-scroll-hidden">
            <table className="w-full border-separate border-spacing-0" style={{ minWidth: 220 + (cols.length - 1) * 96 }}>
              <thead className="sticky top-0 z-10 bg-bg-subtle">
                <tr>{cols.map((c) => <SortHead key={c.key} col={c} sortKey={sortKey} dir={dir} onSort={onSort} />)}</tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="hover:bg-bg-subtle/60">
                    {cols.map((c) => (
                      <td key={c.key} className={cx(td, c.text ? 'sticky left-0 z-[1] bg-surface' : 'whitespace-nowrap text-right tabular-nums')}>{c.cell(p)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {d && rows.length > 0 && (
        <p className="px-1 text-[11px] text-fg-muted">
          A dark mark is a weak number: first time right under {WEAK_FTR_PCT}%, or any overdue NCR. Click a column name to sort.
        </p>
      )}
    </div>
  );
}

/**
 * Party scorecards: a row per contractor, supplier or other party with work in the period. Inspections for everyone
 * who opens it; NCR and snag columns with a Quality right, observations and incidents with a Safety right, recoveries
 * only when the server sends them (money rights). Sorted on the page.
 */
export function ScorecardsPage() {
  const base = useQsBase();
  return (
    <RouteGuard requiredFeature="BMS_FEATURE" requiredPermissions={SCORECARD_PERMS} requireAny fallbackPath={base.startsWith('/employee') ? '/employee' : '/org-admin'}>
      <ScorecardsInner />
    </RouteGuard>
  );
}
