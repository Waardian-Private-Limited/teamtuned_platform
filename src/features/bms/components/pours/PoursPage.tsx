'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { inputCls, TextFilter } from '@/features/quality-safety/components/parts';
import { useLocationNames } from '@/features/quality-safety/hooks/useLocationNames';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import { formatDateTime } from '@/lib/datetime';
import * as api from '../../api/concrete.api';
import type { CubeDue, Pour, PourStatusFilter } from '../../api/concrete.api';
import { m3, POUR_BOXES } from '../../constants/concrete.constants';
import { BoxTile, PourStatusPill } from './parts';
import { StartPourDrawer } from './StartPourDrawer';

type BoxValue = PourStatusFilter | 'all';

/** Cube tests due within 3 days (overdue in red), oldest first; each opens its pour. */
function CubesDue({ siteId, base }: { siteId: number | null; base: string }) {
  const due = useAsync(() => api.cubesDue(siteId), [siteId]);
  const items = due.data?.items || [];
  const names = useLocationNames(items.map((i) => i.site.id));
  if (due.error || !items.length) return null;
  const where = (i: CubeDue) => [names[i.site.id]?.[i.location_id] || i.location_id, i.level, i.zone].filter(Boolean).join(' › ');
  const late = items.filter((i) => i.overdue).length;
  return (
    <Card title="Cubes to test" note={late ? <span className="font-semibold text-[var(--tt-danger)]">{late} overdue</span> : `${items.length} due soon`}>
      <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {items.slice(0, 9).map((i) => (
          <li key={`${i.set_id}-${i.age}`}>
            <Link href={`${base}/pours/${i.pour_id}`}
              className={cx('flex min-h-14 items-center gap-3 rounded-lg border px-3 py-2 hover:bg-bg-subtle', i.overdue ? 'border-[var(--tt-danger)]/50' : 'border-line')}>
              <span className={cx('flex h-10 w-12 shrink-0 flex-col items-center justify-center rounded-md text-[var(--tt-on-primary)]', i.overdue ? 'bg-[var(--tt-danger)]' : 'bg-fg')}>
                <span className="text-sm font-extrabold leading-none">{i.age}</span>
                <span className="text-[9px] font-semibold uppercase">days</span>
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold text-fg">{i.code} · {i.grade}</span>
                <span className="block truncate text-[11px] text-fg-muted">{where(i)}</span>
                <span className={cx('block text-[11px]', i.overdue ? 'font-semibold text-[var(--tt-danger)]' : 'text-fg-muted')}>{i.overdue ? 'Overdue since' : 'Due'} {shortDate(i.due_on)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {items.length > 9 && <p className="text-[11px] text-fg-muted">And {items.length - 9} more.</p>}
    </Card>
  );
}

/** Pours: what is going on, done or on hold, with the cube tests due on top. Click a row to open the pour. */
export function PoursPage() {
  const router = useRouter();
  const params = useSearchParams();
  const base = useQsBase();
  const [box, setBox] = React.useState<BoxValue>('active');
  const [siteId, setSiteId] = React.useState<number | null>(Number(params.get('site')) || null);
  const [grade, setGrade] = React.useState<string | null>(null);
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [starting, setStarting] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const meta = useAsync(() => api.meta(), []);
  const list = useAsync(() => api.list({ status: box === 'all' ? null : box, site_id: siteId, grade, from: from || null, to: to || null, q: search || undefined, page, page_size: pageSize }),
    [box, siteId, grade, from, to, search, page, pageSize]);

  const reset = (fn: () => void) => { fn(); setPage(1); };
  const clear = () => { setSiteId(null); setGrade(null); setFrom(''); setTo(''); setQ(''); setSearch(''); setPage(1); };
  const filtered = Boolean(siteId || grade || from || to || search);
  const sites = meta.data?.sites || [];
  const grades = meta.data?.settings.grades || [];
  const items = list.data?.items || [];
  const open = (p: Pour) => router.push(`${base}/pours/${p.id}`);
  const multiSite = !siteId && sites.length > 1;
  const current = POUR_BOXES.find((b) => b.value === box)!;
  const qty = (p: Pour) => (
    <span className="tabular-nums">
      <span className="font-semibold">{m3(p.actual_m3)}</span>
      <span className="text-fg-muted"> / {m3(p.planned_m3)} m³</span>
    </span>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Pours" count={list.data?.total}
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search number" />
            <Btn icon={Plus} onClick={() => setStarting(true)} className="h-10 px-4">Start a pour</Btn>
          </>
        )}>
        <div className="flex gap-2 overflow-x-auto pb-0.5 tt-scroll-hidden">
          {POUR_BOXES.map((b) => (
            <BoxTile key={b.value} label={b.label} active={box === b.value} onClick={() => reset(() => setBox(b.value))} count={box === b.value ? list.data?.total ?? null : null} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sites.length > 1 && <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={sites.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))} onChange={(v) => reset(() => setSiteId(v))} />}
          {grades.length > 0 && <TextFilter label="Grade" allLabel="All grades" value={grade} options={grades.map((g) => ({ value: g.name, label: g.name }))} onChange={(v) => reset(() => setGrade(v))} />}
          <label className="flex items-center gap-1.5 text-xs text-fg-muted">From
            <input type="date" value={from} max={to || undefined} onChange={(e) => reset(() => setFrom(e.target.value))} aria-label="From date" className={cx(inputCls(), 'h-9 w-auto')} />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-fg-muted">To
            <input type="date" value={to} min={from || undefined} onChange={(e) => reset(() => setTo(e.target.value))} aria-label="To date" className={cx(inputCls(), 'h-9 w-auto')} />
          </label>
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      <CubesDue siteId={siteId} base={base} />

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? (
          <div className="p-2"><TableSkeleton rows={8} columns={7} /></div>
        ) : !items.length ? (
          <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
            title={filtered ? 'Nothing matches these filters' : current.empty}
            description={filtered ? 'Try fewer filters.' : 'Concrete arriving? Start a pour and log each truck.'}
            action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : { label: 'Start a pour', onClick: () => setStarting(true) }} />
        ) : (
          <>
            <div className={cx('hidden min-h-0 flex-1 overflow-hidden transition-opacity md:block', list.loading && 'opacity-70')}>
              <Table minWidth={960} head={[
                { label: 'No.', className: 'w-40' }, { label: 'Place' }, { label: 'Grade', className: 'w-20' }, { label: 'Actual / planned', className: 'w-40' },
                { label: 'Supplier' }, { label: 'Status', className: 'w-32' }, { label: 'Started', className: 'w-40' },
              ]}>
                {items.map((p) => (
                  <tr key={p.id} onClick={() => open(p)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                    <td className={cx(td, 'whitespace-nowrap font-semibold')}>{p.number}</td>
                    <td className={td}>
                      <span className="block max-w-[16rem] truncate">{p.place}</span>
                      {multiSite && <span className="block truncate text-[11px] text-fg-muted">{p.site.name}</span>}
                    </td>
                    <td className={cx(td, 'font-semibold')}>{p.grade}</td>
                    <td className={cx(td, 'whitespace-nowrap')}>{qty(p)}</td>
                    <td className={td}><span className="block max-w-[12rem] truncate">{p.supplier?.name || '—'}</span></td>
                    <td className={td}><PourStatusPill status={p.status} /></td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{formatDateTime(p.started_at)}</td>
                  </tr>
                ))}
              </Table>
            </div>

            <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
              {items.map((p) => (
                <button key={p.id} type="button" onClick={() => open(p)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-fg">{p.number}</span>
                    <PourStatusPill status={p.status} />
                  </span>
                  <span className="text-sm font-semibold text-fg">{p.place}</span>
                  <span className="text-[11px] text-fg-muted">{p.grade} · {qty(p)}{p.supplier ? ` · ${p.supplier.name}` : ''}</span>
                  <span className="text-[11px] text-fg-muted">{formatDateTime(p.started_at)}</span>
                </button>
              ))}
            </div>

            <div className="border-t border-line bg-surface px-4 py-2.5">
              <Pagination currentPage={page} totalPages={Math.max(1, Math.ceil((list.data?.total || 0) / pageSize))} totalItems={list.data?.total || 0} pageSize={pageSize}
                onPageChange={setPage} onPageSizeChange={(s) => { setPageSize(s); setPage(1); }} pageSizeOptions={[20, 50, 100]} />
            </div>
          </>
        )}
      </Panel>

      <StartPourDrawer open={starting} defaultSiteId={siteId} onClose={() => setStarting(false)}
        onDone={(d) => { setStarting(false); router.push(`${base}/pours/${d.id}`); }} />
    </div>
  );
}
