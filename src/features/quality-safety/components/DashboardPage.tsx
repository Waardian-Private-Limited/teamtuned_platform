'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Download } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, orgToday, useOrgTimezone } from '@/lib/datetime';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Chip } from '@/components/ui/FormControls';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useDownloadCenter } from '@/features/downloads/context/DownloadCenterContext';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Table, td } from '@/features/performance/components/ui';
import { LineChart } from '@/features/dpr/components/LineChart';
import { Tile } from '@/features/dpr/components/parts';
import * as api from '../api/qs.api';
import { KIND, KINDS } from '../constants/qs.constants';
import { useQsAccess, useQsBase } from '../hooks/useQsBase';
import { useQsSettings } from '../hooks/useQsSettings';
import type { QsDashboard, QsKind } from '../types/qs.types';
import { fieldLabel, money, num, siteFilterOptions } from '../utils/qs.utils';

type KindFilter = QsKind | 'all';
const AGE: { key: keyof QsDashboard['ageing']; label: string }[] = [
  { key: 'd0_7', label: '0–7 days' }, { key: 'd8_15', label: '8–15 days' }, { key: 'd16_30', label: '16–30 days' }, { key: 'd30_plus', label: 'Over 30 days' },
];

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

const Legend = () => (
  <span className="flex items-center gap-3 text-[11px] text-fg-muted">
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--tt-danger)]" />Overdue</span>
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-fg" />Open</span>
    <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-fg-subtle/60" />Closed</span>
  </span>
);

function ExportDialog({ query, onClose }: { query: { kind?: QsKind | null; site_id?: number | null; from: string; to: string }; onClose: () => void }) {
  const { track } = useDownloadCenter();
  const [format, setFormat] = React.useState<'pdf' | 'xlsx'>('xlsx');
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState('');
  const run = async () => {
    setBusy(true);
    setFailed('');
    try {
      track(await api.exportRegister({ ...query, format }));
      showSuccess('The register is being prepared. Find it in Downloads.');
      onClose();
    } catch (e) { setFailed(messageOf(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open onClose={onClose} title="Download register" maxWidthClassName="max-w-md"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {failed && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{failed}</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn icon={Download} loading={busy} onClick={run}>Download</Btn>
        </div>
      )}>
      <div className="space-y-4">
        <p className="text-xs text-fg-muted">{query.kind ? KIND[query.kind].title : 'NCR, snags and safety observations'} raised {query.from} to {query.to}, with the filters on this page.</p>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg">Format</p>
          <div className="flex gap-2">
            <Chip active={format === 'xlsx'} onClick={() => setFormat('xlsx')}>Excel</Chip>
            <Chip active={format === 'pdf'} onClick={() => setFormat('pdf')}>PDF</Chip>
          </div>
        </div>
      </div>
    </Dialog>
  );
}

/** Quality & Safety at a glance: how many raised, open, late and closed, where, by whom and how fast. */
export function QsDashboardPage() {
  const router = useRouter();
  const base = useQsBase();
  const access = useQsAccess();
  const tz = useOrgTimezone();
  const today = orgToday(tz);
  const [kind, setKind] = React.useState<KindFilter>('all');
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [from, setFrom] = React.useState(() => addDays(today, -89));
  const [to, setTo] = React.useState(today);
  const [exporting, setExporting] = React.useState(false);

  // People without the dashboard permission work from the register.
  React.useEffect(() => { if (!access.viewAll) router.replace(`${base}/ncr`); }, [access.viewAll, base, router]);

  const sites = useAsync(() => api.sites(), [], access.viewAll);
  const k = kind === 'all' ? null : kind;
  const { data, loading, error } = useAsync(() => api.dashboard({ kind: k, site_id: siteId, from, to }), [k, siteId, from, to], access.viewAll && Boolean(from && to));
  const rangeError = from && to && from > to ? 'The start is after the end' : '';
  // Costs and the type's name come from the kinds' forms: costs show when the kind (or any kind, for All) keeps them.
  const forms = useQsSettings().data?.forms ?? null;
  const showCost = forms ? (k ? forms[k].fields.costs.on : KINDS.some((x) => forms[x].fields.costs.on)) : true;
  const categoryTitle = k && forms ? `By ${fieldLabel(forms[k], 'category').toLowerCase()}` : 'By category';

  if (!access.viewAll) return null;
  const t = data?.tiles;
  const go = (q: string) => { if (k) router.push(`${base}/${KIND[k].path}?view=all${siteId ? `&site=${siteId}` : ''}${q}`); };
  const maxAgency = Math.max(1, ...(data?.by_agency || []).map((r) => r.open + r.closed));
  const maxLoc = Math.max(1, ...(data?.by_location || []).map((r) => r.open + r.closed));
  const maxCat = Math.max(1, ...(data?.by_category || []).map((r) => r.open + r.closed));
  const ageMax = Math.max(1, ...AGE.map((a) => data?.ageing[a.key] || 0));
  const nothing = data && !data.tiles.raised && !data.tiles.open;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Quality & Safety" subtitle="NCR, snags and safety observations across your sites"
        actions={<Btn variant="secondary" icon={Download} onClick={() => setExporting(true)} disabled={Boolean(rangeError)}>Export</Btn>}>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<KindFilter> fitText value={kind} onChange={setKind} options={[{ value: 'all', label: 'All' }, ...KINDS.map((x) => ({ value: x, label: KIND[x].short }))]} />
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">{Array.from({ length: 7 }).map((_, i) => <div key={i} className="h-20 animate-pulse rounded-xl bg-bg-subtle" />)}</div>
          <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={5} /></div>
        </div>
      ) : nothing ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Nothing raised in this period" description="Pick a longer date range, or raise the first NCR, snag or safety observation from its register." />
        </div>
      ) : data && t ? (
        <div className={cx('space-y-3 transition-opacity', loading && 'opacity-70')}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
            <Tile label="Raised" value={num(t.raised, 0)} />
            <Tile label="Open" value={num(t.open, 0)} sub={t.responded ? `${t.responded} to approve` : undefined} onClick={k ? () => go('&status=active') : undefined} />
            <Tile label="Overdue" value={num(t.overdue, 0)} tone={t.overdue ? 'bad' : undefined} onClick={k ? () => go('&overdue=1') : undefined} />
            <Tile label="Closed" value={num(t.closed, 0)} onClick={k ? () => go('&status=closed') : undefined} />
            <Tile label="Avg days to close" value={num(t.avg_close_days)} />
            <Tile label="Closed on time" value={t.on_time_pct === null ? '—' : `${num(t.on_time_pct, 0)}%`} />
            {t.closed_direct !== undefined && <Tile label="Closed directly" value={num(t.closed_direct, 0)} sub="no separate check" tone={t.closed_direct ? 'bad' : undefined} />}
            {showCost && <Tile label="Total cost" value={money(t.total_cost)} />}
          </div>

          <Box title="Raised vs closed" note="by week">
            <div className="p-3">
              <LineChart points={data.trend.map((w) => ({ date: w.week, raised: w.raised, closed: w.closed }))} series={[{ key: 'raised', label: 'Raised' }, { key: 'closed', label: 'Closed', dashed: true }]} />
            </div>
          </Box>

          <div className="grid gap-3 xl:grid-cols-2">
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

            <Box title="By tower / location">
              {data.by_location.length ? (
                <Table minWidth={460} head={[{ label: 'Location' }, { label: 'Open', className: 'text-right' }, { label: 'Overdue', className: 'text-right' }, { label: 'Closed', className: 'text-right' }, { label: '', className: 'w-32' }]}>
                  {data.by_location.map((r) => (
                    <tr key={r.name}>
                      <td className={td}><span className="block max-w-[14rem] truncate">{r.name}</span></td>
                      <td className={cx(td, 'text-right tabular-nums')}>{r.open}</td>
                      <td className={cx(td, 'text-right tabular-nums', r.overdue > 0 && 'font-semibold text-[var(--tt-danger)]')}>{r.overdue}</td>
                      <td className={cx(td, 'text-right tabular-nums text-fg-muted')}>{r.closed}</td>
                      <td className={td}><Stack open={r.open} overdue={r.overdue} closed={r.closed} max={maxLoc} /></td>
                    </tr>
                  ))}
                </Table>
              ) : <p className="p-3.5 text-xs text-fg-muted">Nothing in this period.</p>}
            </Box>
          </div>

          <div className="grid gap-3 xl:grid-cols-2">
            <Box title={categoryTitle}>
              <div className="space-y-2.5 p-3.5">
                <Legend />
                {data.by_category.length ? data.by_category.map((r) => (
                  <div key={r.name} className="grid grid-cols-[minmax(0,9rem)_1fr_auto] items-center gap-3">
                    <span className="truncate text-xs text-fg">{r.name}</span>
                    <Stack open={r.open} closed={r.closed} max={maxCat} />
                    <span className="w-16 text-right text-[11px] tabular-nums text-fg-muted">{r.open} / {r.closed}</span>
                  </div>
                )) : <p className="text-xs text-fg-muted">Nothing in this period.</p>}
              </div>
            </Box>

            <Box title="Ageing of open records" note="since the issue date">
              <div className="space-y-2.5 p-3.5">
                {AGE.map((a) => {
                  const n = data.ageing[a.key] || 0;
                  return (
                    <div key={a.key} className="grid grid-cols-[6.5rem_1fr_2.5rem] items-center gap-3">
                      <span className="text-xs text-fg">{a.label}</span>
                      <div className="h-2 overflow-hidden rounded-full bg-bg-subtle"><div className={cx('h-full rounded-full', a.key === 'd30_plus' ? 'bg-[var(--tt-danger)]' : 'bg-fg')} style={{ width: `${(n / ageMax) * 100}%` }} /></div>
                      <span className={cx('text-right text-xs tabular-nums', a.key === 'd30_plus' && n > 0 ? 'font-semibold text-[var(--tt-danger)]' : 'text-fg')}>{n}</span>
                    </div>
                  );
                })}
              </div>
            </Box>
          </div>
        </div>
      ) : null}

      {exporting && <ExportDialog query={{ kind: k, site_id: siteId, from, to }} onClose={() => setExporting(false)} />}
    </div>
  );
}
