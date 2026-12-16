'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Plus, RotateCcw, Users } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { inputCls } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/safety.api';
import type { Talk } from '../../api/safety.api';
import { useUrlState } from '../commercial/parts';
import { RecordTalkDrawer } from './RecordTalkDrawer';
import { useSitePlaces } from './parts';

const people = (t: Talk) => t.attendees_count + t.others_count;

/** Toolbox talks: the talks held at the sites, with how many people attended, filtered by site, dates and topic. */
export function TalksPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['site', 'from', 'to']);
  const siteId = Number(url.site) || null;
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [recording, setRecording] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const { sites } = useSitePlaces(null);
  const list = useAsync(() => api.talks({ site_id: siteId, from: url.from, to: url.to, q: search || undefined, page, limit: pageSize }), [siteId, url.from, url.to, search, page, pageSize]);

  const set = (next: Parameters<typeof setUrl>[0]) => { setUrl(next); setPage(1); };
  const filtered = Boolean(siteId || url.from || url.to || search);
  const clear = () => { set({ site: null, from: null, to: null }); setQ(''); setSearch(''); };
  const items = list.data?.items || [];
  const record = Boolean(list.data?.can.record);
  const multiSite = !siteId && sites.length > 1;
  const open = (t: Talk) => router.push(`${base}/safety/toolbox-talks/${t.id}`);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Toolbox talks" count={list.data?.total} subtitle="Short safety talks before work, with who attended"
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search topic" />
            {record && <Btn icon={Plus} onClick={() => setRecording(true)} className="h-10 px-4">Record talk</Btn>}
          </>
        )}>
        <div className="flex flex-wrap items-center gap-2">
          {sites.length > 1 && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={sites.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))}
              onChange={(v) => set({ site: v })} />
          )}
          <label className="flex items-center gap-1.5 text-xs font-semibold text-fg-muted">From
            <input type="date" value={url.from || ''} max={url.to || undefined} onChange={(e) => set({ from: e.target.value || null })} aria-label="From" className={cx(inputCls(), 'h-9 w-auto')} />
          </label>
          <label className="flex items-center gap-1.5 text-xs font-semibold text-fg-muted">To
            <input type="date" value={url.to || ''} min={url.from || undefined} onChange={(e) => set({ to: e.target.value || null })} aria-label="To" className={cx(inputCls(), 'h-9 w-auto')} />
          </label>
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
          {list.data && (
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-xs font-semibold text-fg">
              <Users className="h-3.5 w-3.5" />{list.data.people.toLocaleString('en-IN')} people in total
            </span>
          )}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={5} /></div>
          : !items.length ? (
            <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
              title={filtered ? 'Nothing matches these filters' : 'No toolbox talks yet'}
              description={filtered ? 'Try fewer filters.' : 'Record each talk with a photo and who attended.'}
              action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : record ? { label: 'Record talk', onClick: () => setRecording(true) } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={820} head={[
                  { label: 'No.', className: 'w-40' }, { label: 'Date', className: 'w-28' }, { label: 'Topic' }, { label: 'Held by', className: 'w-44' }, { label: 'People', className: 'w-24 text-right' },
                ]}>
                  {items.map((t) => (
                    <tr key={t.id} onClick={() => open(t)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                      <td className={cx(td, 'whitespace-nowrap font-semibold')}>{t.number}</td>
                      <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(t.talk_date)}</td>
                      <td className={td}>
                        <span className="block max-w-[22rem] truncate font-semibold">{t.topic}</span>
                        <span className="block truncate text-[11px] text-fg-muted">{multiSite ? `${t.site.name} · ` : ''}{t.place}</span>
                      </td>
                      <td className={td}>{t.conducted_by.name || '—'}</td>
                      <td className={cx(td, 'text-right font-semibold tabular-nums')}>{people(t)}</td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((t) => (
                  <button key={t.id} type="button" onClick={() => open(t)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-fg">{t.number}</span>
                      <span className="text-xs font-semibold tabular-nums text-fg">{people(t)} people</span>
                    </span>
                    <span className="text-sm font-semibold text-fg">{t.topic}</span>
                    <span className="text-[11px] text-fg-muted">{shortDate(t.talk_date)} · {t.conducted_by.name || '—'} · {multiSite ? `${t.site.name} · ` : ''}{t.place}</span>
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

      {record && (
        <RecordTalkDrawer open={recording} defaultSiteId={siteId} onClose={() => setRecording(false)}
          onDone={(t) => { setRecording(false); showSuccess(`${t.number} saved`); void list.refetch(); }} />
      )}
    </div>
  );
}
