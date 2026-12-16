'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDayTime } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, Table, td } from '@/features/performance/components/ui';
import { TextFilter } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as api from '../../api/safety.api';
import type { Permit, PermitStateFilter } from '../../api/safety.api';
import { PERMIT_STATE_FILTERS } from '../../constants/safety.constants';
import { useUrlState } from '../commercial/parts';
import { PickOne } from '../ui';
import { AskPermitDrawer } from './AskPermitDrawer';
import { PermitStatePill, useSitePlaces, windowText } from './parts';

type StateChoice = PermitStateFilter | 'all';
const WHO: { value: 'all' | 'mine'; label: string }[] = [{ value: 'all', label: 'Everyone' }, { value: 'mine', label: 'Asked by me' }];

/** Permits to work: live ones first, filtered by site, state, permit type and who asked; ask for one from here. */
export function PermitsPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['site', 'state', 'type', 'who']);
  const siteId = Number(url.site) || null;
  const state = (PERMIT_STATE_FILTERS.some((s) => s.value === url.state) ? url.state : 'live') as StateChoice;
  const type = url.type || null;
  const mine = url.who === 'mine';
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [asking, setAsking] = React.useState(false);

  const { sites } = useSitePlaces(null);
  const reg = useAsync(() => api.registerSettings(), []);
  const list = useAsync(() => api.permits({ site_id: siteId, state: state === 'all' ? null : state, type, mine, page, limit: pageSize }), [siteId, state, type, mine, page, pageSize]);

  const set = (next: Parameters<typeof setUrl>[0]) => { setUrl(next); setPage(1); };
  const filtered = Boolean(siteId || state !== 'live' || type || mine);
  const clear = () => set({ site: null, state: null, type: null, who: null });
  const items = list.data?.items || [];
  const ask = Boolean(list.data?.can.ask);
  const multiSite = !siteId && sites.length > 1;
  const open = (p: Permit) => router.push(`${base}/safety/permits/${p.id}`);
  const when = (p: Permit) => windowText(p.valid_from, p.valid_to, (iso) => formatDayTime(iso));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Permits to work" count={list.data?.total} subtitle="Approved before risky work starts, closed when it ends"
        actions={ask ? <Btn icon={Plus} onClick={() => setAsking(true)} className="h-10 px-4">Ask for permit</Btn> : undefined}>
        <div className="flex flex-wrap items-center gap-2">
          <PickOne<StateChoice> label="State" value={state} options={PERMIT_STATE_FILTERS} onChange={(v) => set({ state: v === 'live' ? null : v })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sites.length > 1 && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={sites.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))}
              onChange={(v) => set({ site: v })} />
          )}
          {(reg.data?.settings.permit_types.length || 0) > 0 && (
            <TextFilter label="Permit" allLabel="All permits" value={type} options={(reg.data?.settings.permit_types || []).map((t) => ({ value: t.code, label: t.name }))} onChange={(v) => set({ type: v })} />
          )}
          <PickOne<'all' | 'mine'> label="Who asked" value={mine ? 'mine' : 'all'} options={WHO} onChange={(v) => set({ who: v === 'mine' ? 'mine' : null })} />
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={6} /></div>
          : !items.length ? (
            <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
              title={filtered ? 'Nothing matches these filters' : 'No permits yet'}
              description={filtered ? 'Try fewer filters.' : 'Ask for a permit before work at height, hot work, excavation and other risky work.'}
              action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : ask ? { label: 'Ask for permit', onClick: () => setAsking(true) } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={960} head={[
                  { label: 'No.', className: 'w-40' }, { label: 'Permit' }, { label: 'Place' }, { label: 'Time' }, { label: 'Asked by', className: 'w-40' }, { label: 'State', className: 'w-28' },
                ]}>
                  {items.map((p) => (
                    <tr key={p.id} onClick={() => open(p)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                      <td className={cx(td, 'whitespace-nowrap font-semibold')}>{p.number}</td>
                      <td className={td}>
                        <span className="block font-semibold">{p.type_name}</span>
                        <span className="block max-w-[18rem] truncate text-[11px] text-fg-muted">{p.work}</span>
                      </td>
                      <td className={td}>
                        <span className="block max-w-[14rem] truncate">{p.place || 'Whole site'}</span>
                        {multiSite && <span className="block truncate text-[11px] text-fg-muted">{p.site.name}</span>}
                      </td>
                      <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{when(p)}</td>
                      <td className={td}>{p.requested_by.name || '—'}</td>
                      <td className={td}><PermitStatePill state={p.state} /></td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((p) => (
                  <button key={p.id} type="button" onClick={() => open(p)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-fg">{p.number}</span>
                      <PermitStatePill state={p.state} />
                    </span>
                    <span className="text-sm font-semibold text-fg">{p.type_name}</span>
                    <span className="truncate text-xs text-fg">{p.work}</span>
                    <span className="text-[11px] text-fg-muted">{p.place || p.site.name} · {when(p)}</span>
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

      {ask && (
        <AskPermitDrawer open={asking} defaultSiteId={siteId} onClose={() => setAsking(false)}
          onDone={(p) => { setAsking(false); showSuccess(`${p.number} sent for approval`); router.push(`${base}/safety/permits/${p.id}`); }} />
      )}
    </div>
  );
}
