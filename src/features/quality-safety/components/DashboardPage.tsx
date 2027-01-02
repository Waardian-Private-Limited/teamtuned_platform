'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, orgToday, useOrgTimezone } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Table, td } from '@/features/performance/components/ui';
import { LineChart } from '@/features/dpr/components/LineChart';
import { Tile } from '@/features/dpr/components/parts';
import * as api from '../api/qs.api';
import { BLOCK_LABEL, KIND, PARTS, PRIORITY_LABEL, SOURCE_LABEL } from '../constants/qs.constants';
import { BlockIcon } from './MoreTime';
import { QsExportDialog } from './ExportDialog';
import { LeaderboardButton } from './LeaderboardButton';
import { useQsAccess, useQsBase } from '../hooks/useQsBase';
import { useQsSettings } from '../hooks/useQsSettings';
import type { QsAgeing, QsDashDebits, QsDashDelays, QsKind, QsPart, QsPriority, QsSource } from '../types/qs.types';
import { fieldLabel, money, num, shortDate, siteFilterOptions } from '../utils/qs.utils';

type KindFilter = QsKind | 'all';
type SourceFilter = QsSource | 'all';
const AGE: { key: keyof QsAgeing; label: string; short: string }[] = [
  { key: 'd0_3', label: '0–3 days', short: '0–3' }, { key: 'd4_7', label: '4–7 days', short: '4–7' }, { key: 'd8_15', label: '8–15 days', short: '8–15' }, { key: 'd15_plus', label: 'Over 15 days', short: '15+' },
];
const OLDEST: keyof QsAgeing = 'd15_plus';

/** "Concrete › Honeycombing", with the kind first when the dashboard covers several kinds. */
function IssueName({ kind, category, subcategory, showKind }: { kind: QsKind; category: string; subcategory: string | null; showKind: boolean }) {
  return (
    <span className="block max-w-[18rem] truncate">
      {showKind && <span className="mr-1.5 text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{KIND[kind].short}</span>}
      <span className="text-fg">{category}</span>
      {subcategory && <span className="text-fg-muted"> › {subcategory}</span>}
    </span>
  );
}

function Box({ title, note, children, className }: { title: string; note?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-surface', className)}>
      <div className="flex items-baseline justify-between gap-2 border-b border-line px-3.5 py-2.5">
        <h2 className="text-xs font-semibold text-fg sm:text-[13px]">{title}</h2>
        {note && <span className="text-[11px] text-fg-muted">{note}</span>}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}

/**
 * Safety debits (fines on labour contractors and labourers) of the period: the total, by contractor, and the labourers
 * debited most. Recorded and reported only: labour pay does not change.
 */
/** What delays the work: how often each reason was given, and the days it added. */
function DelaysBox({ d }: { d: QsDashDelays }) {
  const max = Math.max(1, ...d.by_reason.map((r) => r.asked));
  return (
    <Box title="What delays the work" note={`${num(d.asked, 0)} requests for a new date · ${num(d.waiting, 0)} waiting for an answer · ${num(d.days, 0)} days added`}>
      <ul className="space-y-2.5 p-3.5">
        {d.by_reason.map((r) => (
          <li key={r.reason_type} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1">
            <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-fg"><BlockIcon reason={r.reason_type} className="h-4 w-4 shrink-0" /><span className="truncate">{BLOCK_LABEL[r.reason_type]}</span></span>
            <span className="text-xs tabular-nums text-fg-muted"><span className="text-sm font-bold text-fg">{r.asked}</span> · {r.days} day{r.days === 1 ? '' : 's'} added</span>
            <span className="col-span-2 block h-1.5 rounded-full bg-bg-subtle"><span className="block h-full rounded-full bg-fg" style={{ width: `${(r.asked / max) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </Box>
  );
}

function DebitsBox({ d, title }: { d: QsDashDebits; title: string }) {
  const max = Math.max(1, ...d.by_contractor.map((r) => r.amount));
  return (
    <Box title={title} note="recorded for reports · labour pay does not change">
      <div className="space-y-3 p-3.5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label="Total debited" value={money(d.total)} />
          <Tile label="Records with debits" value={num(d.records, 0)} />
          <Tile label="Contractors" value={num(d.by_contractor.length, 0)} />
          <Tile label="Labourers" value={num(d.by_contractor.reduce((a, r) => a + r.labourers, 0), 0)} />
        </div>
        {Boolean(d.parked?.records || d.waiting?.records) && (
          <p className="text-xs text-fg-muted">Not in the totals: parked {money(d.parked?.amount ?? 0)} ({d.parked?.records ?? 0} records), waiting for decision {money(d.waiting?.amount ?? 0)} ({d.waiting?.records ?? 0} records).</p>
        )}
        {!d.by_contractor.length ? <p className="text-xs text-fg-muted">No one was debited in this period.</p> : (
          <div className="grid gap-3 xl:grid-cols-2">
            <div className="min-w-0 overflow-hidden rounded-lg border border-line">
              <p className="border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">By contractor</p>
              <Table minWidth={460} head={[{ label: 'Contractor' }, { label: 'Amount', className: 'text-right' }, { label: 'Records', className: 'text-right' }, { label: 'Labourers', className: 'text-right' }, { label: '', className: 'w-24' }]}>
                {d.by_contractor.map((r) => (
                  <tr key={r.contractor_id}>
                    <td className={td}><span className="block max-w-[12rem] truncate">{r.name}</span></td>
                    <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{money(r.amount)}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{r.records}</td>
                    <td className={cx(td, 'text-right tabular-nums text-fg-muted')}>{r.labourers || '—'}</td>
                    <td className={td}><span className="block h-1.5 rounded-full bg-bg-subtle"><span className="block h-full rounded-full bg-fg" style={{ width: `${(r.amount / max) * 100}%` }} /></span></td>
                  </tr>
                ))}
              </Table>
            </div>
            <div className="min-w-0 overflow-hidden rounded-lg border border-line">
              <p className="border-b border-line px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Labourers debited most</p>
              {d.top_labourers.length ? (
                <Table minWidth={460} head={[{ label: 'Labourer' }, { label: 'Contractor' }, { label: 'Amount', className: 'text-right' }, { label: 'Records', className: 'text-right' }]}>
                  {d.top_labourers.map((r) => (
                    <tr key={r.labourer_id}>
                      <td className={td}>
                        <span className="block max-w-[11rem] truncate">{r.name}</span>
                        {r.code && <span className="block text-[11px] text-fg-muted">{r.code}</span>}
                      </td>
                      <td className={td}><span className="block max-w-[10rem] truncate text-fg-muted">{r.contractor}</span></td>
                      <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{money(r.amount)}</td>
                      <td className={cx(td, 'text-right tabular-nums')}>{r.records}</td>
                    </tr>
                  ))}
                </Table>
              ) : <p className="p-3 text-xs text-fg-muted">Only contractors were debited.</p>}
            </div>
          </div>
        )}
      </div>
    </Box>
  );
}

/** Ink for open, grey for closed, red for the overdue part: a stacked bar per row. */
function Stack({ open, overdue = 0, closed, max }: { open: number; overdue?: number; closed: number; max: number }) {
  const w = (n: number) => `${max > 0 ? (n / max) * 100 : 0}%`;
  return (
    <div className="flex h-2 w-full overflow-hidden rounded-full bg-bg-subtle" aria-hidden>
      <div className="h-full bg-[var(--tt-danger)]" style={{ width: w(overdue) }} />
      <div className="h-full bg-fg" style={{ width: w(Math.max(0, open - overdue)) }} />
      <div className="h-full bg-fg-subtle/60" style={{ width: w(closed) }} />
    </div>
  );
}

const SourceLegend = () => (
  <span className="flex items-center gap-3 text-[11px] text-fg-muted">
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-fg" />{SOURCE_LABEL.internal}</span>
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-fg-muted/50" />{SOURCE_LABEL.client}</span>
  </span>
);

const Legend = () => (
  <span className="flex items-center gap-3 text-[11px] text-fg-muted">
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--tt-danger)]" />Overdue</span>
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-fg" />Open</span>
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-fg-subtle/60" />Closed</span>
  </span>
);

/**
 * One BMS part at a glance (Quality: NCR and snags; Safety: safety observations): how many raised, open, late and
 * closed, where, by whom and how fast.
 */
export function QsDashboardPage({ part }: { part: QsPart }) {
  const P = PARTS[part];
  const router = useRouter();
  const base = useQsBase();
  const access = useQsAccess();
  const tz = useOrgTimezone();
  const today = orgToday(tz);
  // A part with one kind has no kind switch: the dashboard is that kind's.
  const [kind, setKind] = React.useState<KindFilter>(P.kinds.length > 1 ? 'all' : P.kinds[0]);
  const [siteId, setSiteId] = React.useState<number | null>(null);
  // All records, our team's only, or the client's only: the whole dashboard follows.
  const [sourceSel, setSourceSel] = React.useState<SourceFilter>('all');
  const source = sourceSel === 'all' ? null : sourceSel;
  const [from, setFrom] = React.useState(() => addDays(today, -89));
  const [to, setTo] = React.useState(today);
  const [exporting, setExporting] = React.useState(false);

  // People without the dashboard permission work from the register.
  const viewAll = access.view[part];
  React.useEffect(() => { if (!viewAll) router.replace(`${base}/${KIND[P.kinds[0]].path}`); }, [viewAll, base, router, P]);

  const sites = useAsync(() => api.sites(), [], viewAll);
  const k = kind === 'all' ? null : kind;
  const { data, loading, error } = useAsync(() => api.dashboard({ kind: k, domain: part, site_id: siteId, from, to, source }), [k, part, siteId, from, to, source], viewAll && Boolean(from && to));
  const rangeError = from && to && from > to ? 'The start is after the end' : '';
  // Costs and the type's name come from the kinds' forms: costs show when the kind (or any kind, for All) keeps them.
  const forms = useQsSettings().data?.forms ?? null;
  const showCost = forms ? (k ? forms[k].fields.costs.on : P.kinds.some((x) => forms[x].fields.costs.on)) : true;
  // Debits (Safety kinds): shown when a kind's form has the debit field on, or when there are debits anyway.
  const showDebit = forms ? (k ? Boolean(forms[k].fields.debit?.on) : P.kinds.some((x) => Boolean(forms[x].fields.debit?.on))) : false;
  const debitLabel = k ? forms?.[k].fields.debit?.label : null;
  const debitTitle = debitLabel && debitLabel !== 'Debit' ? debitLabel : 'Debits';
  const categoryTitle = k && forms ? `By ${fieldLabel(forms[k], 'category').toLowerCase()} and ${fieldLabel(forms[k], 'subcategory').toLowerCase()}` : 'By type and sub-type';

  if (!viewAll) return null;
  const t = data?.tiles;
  // Fixed, past the due date and still waiting for an approver: part of Overdue.
  const lateWaiting = t?.responded_overdue;
  // Repeats name the kind only when the dashboard shows more than one.
  const manyKinds = !k && P.kinds.length > 1;
  const go = (q: string) => { if (k) router.push(`${base}/${KIND[k].path}?view=all${siteId ? `&site=${siteId}` : ''}${q}`); };
  const maxPriority = Math.max(1, ...(data?.by_priority || []).map((r) => r.open + r.closed));
  const maxAgency = Math.max(1, ...(data?.by_agency || []).map((r) => r.open + r.closed));
  const maxCat = Math.max(1, ...(data?.by_category || []).map((r) => r.open + r.closed));
  const ageMax = Math.max(1, ...AGE.map((a) => data?.ageing[a.key] || 0));
  const bySource = data?.ageing_by_source;
  // "Our team 30 · Client 11" under a number; not when the page already shows one of them.
  const sourceRow = (s: QsSource) => data?.by_source.find((r) => r.name === s);
  const split = (key: 'raised' | 'closed') => (source ? undefined : `${SOURCE_LABEL.internal} ${sourceRow('internal')?.[key] ?? 0} · ${SOURCE_LABEL.client} ${sourceRow('client')?.[key] ?? 0}`);
  const maxSource = Math.max(1, ...(data?.by_source || []).map((r) => r.open + r.closed));
  const nothing = data && !data.tiles.raised && !data.tiles.open;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title={`${P.title} dashboard`} subtitle={`${P.kinds.map((x) => KIND[x].title).join(' and ')} across your sites`}
        actions={<><LeaderboardButton part={part} /><Btn variant="secondary" icon={Download} onClick={() => setExporting(true)} disabled={Boolean(rangeError)}>Export</Btn></>}>
        <div className="flex flex-wrap items-center gap-2">
          {P.kinds.length > 1 && <SegmentedControl<KindFilter> fitText value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...P.kinds.map((x) => ({ value: x, label: KIND[x].one }))]} />}
          <SegmentedControl<SourceFilter> fitText value={sourceSel} onChange={setSourceSel}
            options={[{ value: 'all', label: 'All' }, { value: 'internal', label: SOURCE_LABEL.internal }, { value: 'client', label: SOURCE_LABEL.client }]} />
          {(sites.data?.sites.length || 0) > 1 && <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={siteFilterOptions(sites.data)} onChange={setSiteId} />}
          <div className="flex items-center gap-1.5">
            <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} aria-label="From" aria-invalid={Boolean(rangeError)}
              className={cx('h-9 rounded-lg border bg-surface px-2 text-xs text-fg outline-none focus:ring-1 sm:text-sm', rangeError ? 'border-[var(--tt-danger)] focus:ring-[var(--tt-danger)]' : 'border-line focus:border-[var(--tt-primary)] focus:ring-[var(--tt-primary)]')} />
            <span className="text-xs text-fg-muted">to</span>
            <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} aria-label="To"
              className="h-9 rounded-lg border border-line bg-surface px-2 text-xs text-fg outline-none focus:border-[var(--tt-primary)] focus:ring-1 focus:ring-[var(--tt-primary)] sm:text-sm" />
          </div>
        </div>
        {rangeError && <p className="text-xs font-medium text-[var(--tt-danger)]">{rangeError}</p>}
      </PageHead>

      {error && <p className="text-sm text-[var(--tt-danger)]">{error}</p>}
      {loading && !data ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-5">{Array.from({ length: 10 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-bg-subtle" />)}</div>
          <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={5} /></div>
        </div>
      ) : nothing ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Nothing raised in this period" description="Pick a longer date range, or raise the first one from its register." />
        </div>
      ) : data && t ? (
        <div className={cx('space-y-3 transition-opacity', loading && 'opacity-70')}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-5">
            <Tile label="Raised" value={num(t.raised, 0)} sub={split('raised')} />
            <Tile label="Open" value={num(t.open, 0)} sub="to be fixed" onClick={k ? () => go('&status=open') : undefined} />
            <Tile label="Waiting for approval" value={num(t.responded, 0)} sub={t.responded && lateWaiting !== undefined ? `${lateWaiting} past due date` : undefined} onClick={k ? () => go('&status=responded') : undefined} />
            <Tile label="Overdue" value={num(t.overdue, 0)} tone={t.overdue ? 'bad' : undefined} sub={t.overdue && lateWaiting !== undefined ? `${t.overdue - lateWaiting} to fix · ${lateWaiting} to approve` : undefined} onClick={k ? () => go('&overdue=1') : undefined} />
            <Tile label="Closed" value={num(t.closed, 0)} sub={split('closed')} onClick={k ? () => go('&status=closed') : undefined} />
            <Tile label="Avg days to close" value={num(t.avg_close_days)} />
            <Tile label="Closed on time" value={t.on_time_pct === null ? '—' : `${num(t.on_time_pct, 0)}%`} />
            {t.closed_direct !== undefined && <Tile label="Closed directly" value={num(t.closed_direct, 0)} sub="no separate check" tone={t.closed_direct ? 'bad' : undefined} />}
            {showCost && <Tile label="Total cost" value={money(t.total_cost)} />}
          </div>

          {!source && (
            <Box title="Our team and client" note="by who raised it">
              <Table minWidth={560} head={[{ label: 'Raised by' }, { label: 'Raised', className: 'text-right' }, { label: 'Open', className: 'text-right' }, { label: 'Overdue', className: 'text-right' }, { label: 'Closed', className: 'text-right' }, { label: 'Closed %', className: 'text-right' }, { label: '', className: 'w-40' }]}>
                {data.by_source.map((r) => (
                  <tr key={r.name}>
                    <td className={cx(td, 'font-semibold')}>{SOURCE_LABEL[r.name as QsSource] || r.name}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{r.raised}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{r.open}</td>
                    <td className={cx(td, 'text-right tabular-nums', r.overdue > 0 && 'font-semibold text-[var(--tt-danger)]')}>{r.overdue}</td>
                    <td className={cx(td, 'text-right font-semibold tabular-nums')}>{r.closed}</td>
                    <td className={cx(td, 'text-right tabular-nums text-fg-muted')}>{r.raised ? `${Math.round((r.closed / r.raised) * 100)}%` : '—'}</td>
                    <td className={td}><Stack open={r.open} overdue={r.overdue} closed={r.closed} max={maxSource} /></td>
                  </tr>
                ))}
              </Table>
            </Box>
          )}

          <Box title="Raised vs closed" note="by week">
            <div className="p-3">
              <LineChart points={data.trend.map((w) => ({ date: w.week, raised: w.raised, closed: w.closed }))} series={[{ key: 'raised', label: 'Raised' }, { key: 'closed', label: 'Closed', dashed: true }]} />
            </div>
          </Box>

          <div className="grid gap-3 xl:grid-cols-2">
            <Box title="Ageing of open records" note="since the issue date">
              <div className="space-y-2.5 p-3.5">
                {!source && <SourceLegend />}
                {AGE.map((a) => {
                  const n = data.ageing[a.key] || 0;
                  const mine = bySource?.internal[a.key] || 0;
                  const theirs = bySource?.client[a.key] || 0;
                  const old = a.key === OLDEST && n > 0;
                  return (
                    <div key={a.key} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3">
                      <span className="text-xs text-fg">{a.label}</span>
                      <div className="min-w-0">
                        {source ? (
                          <div className="h-2 overflow-hidden rounded-full bg-bg-subtle"><div className={cx('h-full rounded-full', old ? 'bg-[var(--tt-danger)]' : 'bg-fg')} style={{ width: `${(n / ageMax) * 100}%` }} /></div>
                        ) : (
                          <>
                            <div className="flex h-2 overflow-hidden rounded-full bg-bg-subtle" aria-hidden>
                              <div className="h-full bg-fg" style={{ width: `${(mine / ageMax) * 100}%` }} />
                              <div className="h-full bg-fg-muted/50" style={{ width: `${(theirs / ageMax) * 100}%` }} />
                            </div>
                            <p className="mt-0.5 text-[11px] tabular-nums text-fg-muted">{SOURCE_LABEL.internal} {mine} · {SOURCE_LABEL.client} {theirs}</p>
                          </>
                        )}
                      </div>
                      <span className={cx('text-right text-xs tabular-nums', old ? 'font-semibold text-[var(--tt-danger)]' : 'text-fg')}>{n}</span>
                    </div>
                  );
                })}
              </div>
            </Box>

            <Box title="By priority">
              <Table minWidth={460} head={[{ label: 'Priority' }, { label: 'Raised', className: 'text-right' }, { label: 'Open', className: 'text-right' }, { label: 'Overdue', className: 'text-right' }, { label: 'Closed', className: 'text-right' }, { label: '', className: 'w-32' }]}>
                {data.by_priority.map((r) => (
                  <tr key={r.name}>
                    <td className={cx(td, r.name === 'critical' || r.name === 'high' ? 'font-semibold' : undefined)}>{PRIORITY_LABEL[r.name as QsPriority] || r.name}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{r.raised}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{r.open}</td>
                    <td className={cx(td, 'text-right tabular-nums', r.overdue > 0 && 'font-semibold text-[var(--tt-danger)]')}>{r.overdue}</td>
                    <td className={cx(td, 'text-right tabular-nums text-fg-muted')}>{r.closed}</td>
                    <td className={td}><Stack open={r.open} overdue={r.overdue} closed={r.closed} max={maxPriority} /></td>
                  </tr>
                ))}
              </Table>
            </Box>
          </div>

          <Box title="Tower-wise" note="open records and how long they have been open">
            {data.by_location.length ? (
              <Table minWidth={source ? 620 : 760} head={[
                { label: 'Tower / area' }, { label: 'Open', className: 'text-right' },
                ...(source ? [] : [{ label: SOURCE_LABEL.internal, className: 'text-right' }, { label: SOURCE_LABEL.client, className: 'text-right' }]),
                { label: 'Overdue', className: 'text-right' }, ...AGE.map((a) => ({ label: a.short === '15+' ? 'Over 15' : a.short, className: 'text-right' })),
                { label: 'Closed', className: 'text-right' },
              ]}>
                {data.by_location.map((r) => (
                  <tr key={r.name}>
                    <td className={td}><span className="block max-w-[16rem] truncate">{r.name}</span></td>
                    <td className={cx(td, 'text-right font-semibold tabular-nums')}>{r.open}</td>
                    {!source && <td className={cx(td, 'text-right tabular-nums')}>{r.open_internal}</td>}
                    {!source && <td className={cx(td, 'text-right tabular-nums')}>{r.open_client}</td>}
                    <td className={cx(td, 'text-right tabular-nums', r.overdue > 0 && 'font-semibold text-[var(--tt-danger)]')}>{r.overdue}</td>
                    {AGE.map((a) => {
                      const n = r.ageing?.[a.key] || 0;
                      return <td key={a.key} className={cx(td, 'text-right tabular-nums', !n ? 'text-fg-subtle' : a.key === OLDEST ? 'font-semibold text-[var(--tt-danger)]' : undefined)}>{n}</td>;
                    })}
                    <td className={cx(td, 'text-right tabular-nums text-fg-muted')}>{r.closed}</td>
                  </tr>
                ))}
              </Table>
            ) : <p className="p-3.5 text-xs text-fg-muted">Nothing in this period.</p>}
          </Box>

          <Box title="Issues that keep coming back" note="same type and sub-type raised twice or more">
            {data.repeats.length ? (
              <Table minWidth={820} head={[
                { label: 'Issue' }, { label: 'Times raised', className: 'text-right' }, { label: 'Open', className: 'text-right' },
                { label: 'From client', className: 'text-right' }, { label: 'Where' }, { label: 'Last raised', className: 'w-28' },
              ]}>
                {data.repeats.map((r) => (
                  <tr key={`${r.kind}|${r.category}|${r.subcategory || ''}`}>
                    <td className={td}><IssueName kind={r.kind} category={r.category} subcategory={r.subcategory} showKind={manyKinds} /></td>
                    <td className={cx(td, 'text-right font-semibold tabular-nums')}>{r.raised}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{r.open}</td>
                    <td className={cx(td, 'text-right tabular-nums', !r.client && 'text-fg-subtle')}>{r.client}</td>
                    <td className={td}>
                      <div className="flex max-w-[22rem] flex-wrap gap-1">
                        {r.places.map((p) => (
                          <span key={p.name} className={cx('inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px]', p.raised > 1 ? 'border-fg bg-fg text-fg-inverted' : 'border-line text-fg-muted')}>
                            <span className="max-w-[12rem] truncate">{p.name}</span><span className="font-semibold tabular-nums">{p.raised}</span>
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(r.last_date)}</td>
                  </tr>
                ))}
              </Table>
            ) : <p className="p-3.5 text-xs text-fg-muted">No type and sub-type raised more than once in this period.</p>}
          </Box>

          <Box title="Repeated at the same tower" note="the same issue twice or more at one tower">
            {data.hotspots.length ? (
              <Table minWidth={820} head={[
                { label: 'Tower' }, { label: 'Issue' }, { label: 'Times raised', className: 'text-right' }, { label: 'Open', className: 'text-right' },
                { label: 'From client', className: 'text-right' }, { label: 'Records' }, { label: 'Last raised', className: 'w-28' },
              ]}>
                {data.hotspots.map((h) => (
                  <tr key={`${h.place}|${h.kind}|${h.category}|${h.subcategory || ''}`}>
                    <td className={cx(td, 'font-semibold')}><span className="block max-w-[14rem] truncate">{h.place}</span></td>
                    <td className={td}><IssueName kind={h.kind} category={h.category} subcategory={h.subcategory} showKind={manyKinds} /></td>
                    <td className={cx(td, 'text-right font-semibold tabular-nums')}>{h.raised}</td>
                    <td className={cx(td, 'text-right tabular-nums')}>{h.open}</td>
                    <td className={cx(td, 'text-right tabular-nums', !h.client && 'text-fg-subtle')}>{h.client}</td>
                    <td className={cx(td, 'text-[11px] text-fg-muted')}><span className="block max-w-[16rem] truncate" title={h.numbers.join(', ')}>{h.numbers.join(', ')}</span></td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(h.last_date)}</td>
                  </tr>
                ))}
              </Table>
            ) : <p className="p-3.5 text-xs text-fg-muted">No issue raised twice at the same tower in this period.</p>}
          </Box>

          <div className="grid gap-3 xl:grid-cols-2">
            <Box title={categoryTitle}>
              <div className="space-y-3 p-3.5">
                <Legend />
                {data.by_category.length ? data.by_category.map((r) => (
                  <div key={r.name} className="space-y-1">
                    <div className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3">
                      <span className="truncate text-xs font-semibold text-fg">{r.name}</span>
                      <Stack open={r.open} closed={r.closed} max={maxCat} />
                      <span className="w-16 text-right text-[11px] tabular-nums text-fg-muted">{r.open} / {r.closed}</span>
                    </div>
                    {r.subcategories.length > 0 && !(r.subcategories.length === 1 && r.subcategories[0].name === null) && (
                      <ul className="space-y-0.5 border-l border-line pl-3">
                        {r.subcategories.map((sub) => (
                          <li key={sub.name ?? '_none'} className="flex items-center justify-between gap-3 text-[11px]">
                            <span className={cx('truncate', sub.name === null ? 'text-fg-muted' : 'text-fg')}>{sub.name ?? 'No sub-type'}</span>
                            <span className="shrink-0 tabular-nums text-fg-muted">{sub.raised} raised · {sub.open} open</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )) : <p className="text-xs text-fg-muted">Nothing in this period.</p>}
              </div>
            </Box>

            <Box title="By agency" note={data.by_agency.length ? undefined : 'none'}>
              {data.by_agency.length ? (
                <Table minWidth={520} head={[{ label: 'Agency' }, { label: 'Open', className: 'text-right' }, { label: 'Overdue', className: 'text-right' }, { label: 'Closed', className: 'text-right' }, ...(showCost ? [{ label: 'Cost', className: 'text-right' }] : []), { label: '', className: 'w-32' }]}>
                  {data.by_agency.map((r) => (
                    <tr key={r.name}>
                      <td className={td}><span className="block max-w-[14rem] truncate">{r.name}</span></td>
                      <td className={cx(td, 'text-right tabular-nums')}>{r.open}</td>
                      <td className={cx(td, 'text-right tabular-nums', r.overdue > 0 && 'font-semibold text-[var(--tt-danger)]')}>{r.overdue}</td>
                      <td className={cx(td, 'text-right tabular-nums text-fg-muted')}>{r.closed}</td>
                      {showCost && <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{r.cost ? money(r.cost) : '—'}</td>}
                      <td className={td}><Stack open={r.open} overdue={r.overdue} closed={r.closed} max={maxAgency} /></td>
                    </tr>
                  ))}
                </Table>
              ) : <p className="p-3.5 text-xs text-fg-muted">No agency named in this period.</p>}
            </Box>
          </div>

          {data.delays && data.delays.asked > 0 && <DelaysBox d={data.delays} />}
          {data.debits && (showDebit || data.debits.total > 0 || Boolean(data.debits.parked?.records || data.debits.waiting?.records)) && <DebitsBox d={data.debits} title={debitTitle} />}
        </div>
      ) : null}

      {exporting && <QsExportDialog part={part} kind={P.kinds.length > 1 ? { picked: k } : { fixed: P.kinds[0] }} start={{ site_id: siteId, from, to, source }} sites={sites.data} onClose={() => setExporting(false)} />}
    </div>
  );
}
