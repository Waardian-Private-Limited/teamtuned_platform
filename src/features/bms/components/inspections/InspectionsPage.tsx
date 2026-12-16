'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { LayoutGrid, Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { TextFilter } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/inspections.api';
import * as setup from '../../api/setup.api';
import type { InspectionBox, InspectionItem, InspectionStatus } from '../../api/inspections.api';
import { ANYONE, BOXES, STATUS_FILTERS } from '../../constants/inspections.constants';
import { InspectionStatusPill, ResultText } from '../ui';
import { RaiseInspectionDrawer } from './RaiseInspectionDrawer';

type StatusFilter = InspectionStatus | 'active';

/** One box: its name and how many are in it (All shows the total of the list when it is open). */
function BoxTile({ label, count, active, onClick }: { label: string; count: number | null; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cx('flex min-h-[4.25rem] min-w-[8rem] flex-1 flex-col justify-between rounded-xl border p-3 text-left transition-colors',
        active ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line bg-surface text-fg hover:bg-bg-subtle')}>
      <span className={cx('text-[11px] font-semibold', active ? 'opacity-80' : 'text-fg-muted')}>{label}</span>
      <span className="text-xl font-extrabold leading-none tabular-nums">{count ?? '—'}</span>
    </button>
  );
}

/**
 * Inspections: what I have to inspect, approve or get signed, what I raised, or all I can see. Click a row to open it;
 * "Site board" shows every stage of one place.
 */
export function InspectionsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const base = useQsBase();
  const [view, setView] = React.useState<InspectionBox>(() => (BOXES.some((b) => b.value === params.get('view')) ? (params.get('view') as InspectionBox) : 'todo'));
  const [siteId, setSiteId] = React.useState<number | null>(Number(params.get('site')) || null);
  const [workflowId, setWorkflowId] = React.useState<number | null>(null);
  // A link may name the status (the BMS dashboard opens waiting ones with `status=active`).
  const [status, setStatus] = React.useState<StatusFilter | null>(() => (STATUS_FILTERS.find((x) => x.value === params.get('status'))?.value) ?? null);
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [raising, setRaising] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const meta = useAsync(() => api.meta(), []);
  const flows = useAsync(() => setup.workflows(), []);
  const list = useAsync(() => api.list({ view, status, site_id: siteId, workflow_id: workflowId, q: search || undefined, page, page_size: pageSize }),
    [view, status, siteId, workflowId, search, page, pageSize]);

  const reset = (fn: () => void) => { fn(); setPage(1); };
  const clear = () => { setSiteId(null); setWorkflowId(null); setStatus(null); setQ(''); setSearch(''); setPage(1); };
  const filtered = Boolean(siteId || workflowId || status || search);
  const sites = meta.data?.sites || [];
  const items = list.data?.items || [];
  const counts = list.data?.counts;
  const open = (i: InspectionItem) => router.push(`${base}/inspections/${i.id}`);
  const multiSite = !siteId && sites.length > 1;
  const box = BOXES.find((b) => b.value === view)!;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Inspections" count={list.data?.total}
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search number or stage" />
            <Btn variant="secondary" icon={LayoutGrid} onClick={() => router.push(`${base}/inspections/board${siteId ? `?site=${siteId}` : ''}`)}>Site board</Btn>
            <Btn icon={Plus} onClick={() => setRaising(true)}>Raise inspection</Btn>
          </>
        )}>
        <div className="flex gap-2 overflow-x-auto pb-0.5 tt-scroll-hidden">
          {BOXES.map((b) => (
            <BoxTile key={b.value} label={b.label} active={view === b.value} onClick={() => reset(() => setView(b.value))}
              count={b.value === 'all' ? (view === 'all' ? list.data?.total ?? null : null) : counts?.[b.value] ?? null} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sites.length > 1 && <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={sites.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))} onChange={(v) => reset(() => setSiteId(v))} />}
          {(flows.data?.items.length || 0) > 0 && <SearchableFilterDropdown label="Workflow" allLabel="All workflows" value={workflowId} options={flows.data!.items.map((w) => ({ value: w.id, label: w.name }))} onChange={(v) => reset(() => setWorkflowId(v))} />}
          <TextFilter label="Status" allLabel="Any status" value={status} options={STATUS_FILTERS} onChange={(v) => reset(() => setStatus(v as StatusFilter | null))} />
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? (
          <div className="p-2"><TableSkeleton rows={8} columns={7} /></div>
        ) : !items.length ? (
          <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
            title={filtered ? 'Nothing matches these filters' : box.empty}
            description={filtered ? 'Try fewer filters.' : 'Work ready for checking? Raise an inspection from the site board.'}
            action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : { label: 'Open the site board', onClick: () => router.push(`${base}/inspections/board`) }} />
        ) : (
          <>
            <div className={cx('hidden min-h-0 flex-1 overflow-hidden transition-opacity md:block', list.loading && 'opacity-70')}>
              <Table minWidth={1000} head={[
                { label: 'No.', className: 'w-36' }, { label: 'Stage' }, { label: 'Place' }, { label: 'Contractor' }, { label: 'Status', className: 'w-44' },
                { label: 'Inspector' }, { label: 'Raised', className: 'w-24' }, { label: 'Ready at', className: 'w-24' },
              ]}>
                {items.map((i) => (
                  <tr key={i.id} onClick={() => open(i)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                    <td className={cx(td, 'whitespace-nowrap font-semibold')}>{i.number}{i.round > 1 && <span className="ml-1 text-[11px] font-normal text-fg-muted">· round {i.round}</span>}</td>
                    <td className={td}>
                      <span className="block max-w-[14rem] truncate font-medium">{i.stage.name}</span>
                      <span className="block max-w-[14rem] truncate text-[11px] text-fg-muted">{i.workflow.name}</span>
                    </td>
                    <td className={td}>
                      <span className="block max-w-[14rem] truncate">{i.place.label || '—'}</span>
                      {multiSite && <span className="block truncate text-[11px] text-fg-muted">{i.site.name}</span>}
                    </td>
                    <td className={td}><span className="block max-w-[10rem] truncate">{i.party?.name || '—'}</span></td>
                    <td className={td}><span className="flex flex-col items-start gap-0.5"><InspectionStatusPill status={i.status} /><ResultText result={i.result} /></span></td>
                    <td className={td}><span className={cx('block max-w-[9rem] truncate', !i.assigned_to && 'text-fg-muted')}>{i.assigned_to?.name || ANYONE}</span></td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(i.created_at)}</td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{i.requested_for ? shortDate(i.requested_for) : '—'}</td>
                  </tr>
                ))}
              </Table>
            </div>

            <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
              {items.map((i) => (
                <button key={i.id} type="button" onClick={() => open(i)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-fg">{i.number}</span>
                    <InspectionStatusPill status={i.status} />
                  </span>
                  <span className="text-sm font-semibold text-fg">{i.stage.name}</span>
                  <span className="truncate text-[11px] text-fg-muted">{i.place.label || '—'}{i.party ? ` · ${i.party.name}` : ''}</span>
                  <span className="text-[11px] text-fg-muted">{i.assigned_to?.name || ANYONE} · {shortDate(i.created_at)}</span>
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

      <RaiseInspectionDrawer open={raising} defaultSiteId={siteId} onClose={() => setRaising(false)}
        onDone={(d) => { setRaising(false); router.push(`${base}/inspections/${d.id}`); }} />
    </div>
  );
}
