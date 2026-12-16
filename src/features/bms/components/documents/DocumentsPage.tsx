'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { TextFilter } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/safety.api';
import type { DocFilterState, DocGroup, DocStatus, RegisterDocument } from '../../api/safety.api';
import { DOC_GROUP_LABEL, DOC_GROUPS, DOC_RESULT_LABEL, DOC_STATE_LABEL } from '../../constants/safety.constants';
import { useUrlState } from '../commercial/parts';
import { PickOne } from '../ui';
import { DocStatePill, useSitePlaces } from '../safety/parts';
import { AddDocumentDrawer } from './AddDocumentDrawer';

type Show = 'active' | 'superseded' | 'removed' | 'all';
const SHOW: { value: Show; label: string }[] = [
  { value: 'active', label: 'Current' }, { value: 'superseded', label: 'Old revisions' }, { value: 'removed', label: 'Removed' }, { value: 'all', label: 'All' },
];
/** The shown state (active documents only; the BMS dashboard links here with `state=expiring` or `state=expired`). */
const STATES: DocFilterState[] = ['valid', 'expiring', 'expired', 'failed'];
type Scope = 'all' | 'company';
const SCOPE: { value: Scope; label: string }[] = [{ value: 'all', label: 'Sites and company' }, { value: 'company', label: 'Company-wide only' }];

/**
 * The document register: test certificates, calibrations, drawings, licences and insurance, for a site or the whole
 * company. Filters: site, company-wide only, type, group, and what ends in the next 30 days (or has ended).
 */
export function DocumentsPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['site', 'scope', 'type', 'group', 'soon', 'show', 'state']);
  const siteId = Number(url.site) || null;
  const scope: Scope = url.scope === 'company' ? 'company' : 'all';
  const type = url.type || null;
  const group = (DOC_GROUPS.includes(url.group as DocGroup) ? url.group : null) as DocGroup | null;
  const soon = url.soon === '1';
  const state = (STATES.includes(url.state as DocFilterState) ? url.state : null) as DocFilterState | null;
  const show = (SHOW.some((s) => s.value === url.show) ? url.show : 'active') as Show;
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [adding, setAdding] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const { sites } = useSitePlaces(null);
  const reg = useAsync(() => api.registerSettings(), []);
  const list = useAsync(() => api.documents({
    site_id: scope === 'company' ? null : siteId, company: scope === 'company', type, group, status: show as DocStatus | 'all', expiring_days: soon ? 30 : null,
    state, q: search || undefined, page, limit: pageSize,
  }), [siteId, scope, type, group, show, soon, state, search, page, pageSize]);

  const set = (next: Parameters<typeof setUrl>[0]) => { setUrl(next); setPage(1); };
  const filtered = Boolean(siteId || scope !== 'all' || type || group || soon || state || show !== 'active' || search);
  const clear = () => { set({ site: null, scope: null, type: null, group: null, soon: null, show: null, state: null }); setQ(''); setSearch(''); };
  const items = list.data?.items || [];
  const add = Boolean(list.data?.can.add);
  const open = (d: RegisterDocument) => router.push(`${base}/documents/${d.id}`);
  const typeOptions = (reg.data?.settings.document_types || []).filter((t) => !group || t.group === group).map((t) => ({ value: t.code, label: t.name }));
  const sub = (d: RegisterDocument) => [d.number, d.revision].filter(Boolean).join(' · ');

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Documents" count={list.data?.total} subtitle="Test certificates, calibrations, drawings, licences and insurance, with their end dates"
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search title, number or equipment" />
            {add && <Btn icon={Plus} onClick={() => setAdding(true)} className="h-10 px-4">Add document</Btn>}
          </>
        )}>
        <div className="flex flex-wrap items-center gap-2">
          <PickOne<Show> label="Show" value={show} options={SHOW} onChange={(v) => set({ show: v === 'active' ? null : v, ...(v !== 'active' ? { state: null } : {}) })} />
          <button type="button" aria-pressed={soon} onClick={() => set({ soon: soon ? null : '1' })}
            className={cx('inline-flex min-h-10 items-center rounded-full border px-3.5 text-xs font-semibold sm:text-[13px]', soon ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line text-fg hover:bg-bg-subtle')}>
            Ending in 30 days
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PickOne<Scope> label="Scope" value={scope} options={SCOPE} onChange={(v) => set({ scope: v === 'all' ? null : v, site: v === 'company' ? null : url.site })} />
          {scope !== 'company' && sites.length > 1 && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={sites.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))}
              onChange={(v) => set({ site: v })} />
          )}
          <TextFilter label="Group" allLabel="All groups" value={group} options={DOC_GROUPS.map((g) => ({ value: g, label: DOC_GROUP_LABEL[g] }))} onChange={(v) => set({ group: v, type: null })} />
          <TextFilter label="State" allLabel="Any state" value={state} options={STATES.map((x) => ({ value: x, label: DOC_STATE_LABEL[x] }))}
            onChange={(v) => set({ state: v, ...(v ? { show: null } : {}) })} />
          {typeOptions.length > 0 && <TextFilter label="Type" allLabel="All types" value={type} options={typeOptions} onChange={(v) => set({ type: v })} />}
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={6} /></div>
          : !items.length ? (
            <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
              title={filtered ? 'Nothing matches these filters' : 'No documents yet'}
              description={filtered ? 'Try fewer filters.' : 'Keep test certificates, calibrations, drawings, licences and insurance here, with reminders before they end.'}
              action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : add ? { label: 'Add document', onClick: () => setAdding(true) } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={980} head={[
                  { label: 'Document' }, { label: 'Type', className: 'w-48' }, { label: 'Where' }, { label: 'Result', className: 'w-20' }, { label: 'Valid until', className: 'w-28' }, { label: 'State', className: 'w-32' },
                ]}>
                  {items.map((d) => (
                    <tr key={d.id} onClick={() => open(d)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                      <td className={td}>
                        <span className="block max-w-[20rem] truncate font-semibold">{d.title}</span>
                        {sub(d) && <span className="block truncate text-[11px] text-fg-muted">{sub(d)}</span>}
                      </td>
                      <td className={td}>
                        <span className="block truncate">{d.type_name}</span>
                        <span className="block text-[11px] text-fg-muted">{DOC_GROUP_LABEL[d.group]}</span>
                      </td>
                      <td className={td}>
                        <span className="block max-w-[14rem] truncate">{d.site?.name || 'Whole company'}</span>
                        {d.site_id > 0 && <span className="block truncate text-[11px] text-fg-muted">{d.place}</span>}
                      </td>
                      <td className={cx(td, d.result === 'fail' && 'font-semibold text-[var(--tt-danger)]')}>{DOC_RESULT_LABEL[d.result]}</td>
                      <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{d.valid_to ? shortDate(d.valid_to) : 'No end'}</td>
                      <td className={td}><DocStatePill state={d.state} /></td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((d) => (
                  <button key={d.id} type="button" onClick={() => open(d)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-fg">{d.title}</span>
                      <DocStatePill state={d.state} />
                    </span>
                    <span className="text-xs text-fg">{d.type_name}{sub(d) ? ` · ${sub(d)}` : ''}</span>
                    <span className="text-[11px] text-fg-muted">{d.site ? `${d.site.name} · ${d.place}` : 'Whole company'} · {d.valid_to ? `until ${shortDate(d.valid_to)}` : 'No end'}{d.result !== 'na' ? ` · ${DOC_RESULT_LABEL[d.result]}` : ''}</span>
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

      {add && (
        <AddDocumentDrawer open={adding} defaultSiteId={siteId} company={Boolean(list.data?.can.company)} onClose={() => setAdding(false)}
          onDone={(d) => { setAdding(false); showSuccess('Document added'); router.push(`${base}/documents/${d.id}`); }} />
      )}
    </div>
  );
}
