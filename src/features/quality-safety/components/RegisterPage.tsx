'use client';

import React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { CalendarClock, Download, MapPin, Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { QsExportDialog, type ExportExtra } from './ExportDialog';
import { LeaderboardButton } from './LeaderboardButton';
import { BLOCK_LABEL, DEBIT_KINDS, KIND, OPEN_ASSIGNEE, PART_OF, PRIORITIES, PRIORITY_LABEL, SOURCE_LABEL, SOURCES, STATUS_FILTERS, VIEW_LABEL, VIEWS } from '../constants/qs.constants';
import { useLocationNames } from '../hooks/useLocationNames';
import { useQsAccess, useQsBase } from '../hooks/useQsBase';
import type { QsCase, QsKind, QsPriority, QsSource, QsStatus, QsView } from '../types/qs.types';
import { fieldLabel, firstSiteOf, locationLabel, money, progressText, shortDate, siteFilterOptions, siteName } from '../utils/qs.utils';
import { ClientMark, Delay, LateBadge, PriorityPill, StatusPill, TextFilter, Thumb } from './parts';
import { RaiseDrawer } from './RaiseDrawer';

type StatusFilter = QsStatus | 'active' | 'blocked';

/** The work is blocked and a new date is asked. */
const Blocked = ({ c }: { c: QsCase }) => (c.time_request ? (
  <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-fg px-2 py-0.5 text-[11px] font-semibold text-[var(--tt-on-primary)]" title={`Suggests ${shortDate(c.time_request.suggested_due)}`}>
    <CalendarClock className="h-3 w-3 shrink-0" /><span className="truncate">{BLOCK_LABEL[c.time_request.reason_type]}</span>
  </span>
) : null);

/** The status pill and, under it, where the record stands (fixing, checking at level n of m, sent back). */
function StatusCell({ c }: { c: QsCase }) {
  const text = progressText(c.progress);
  const back = c.progress?.step === 'fix' && c.progress.sent_back > 0;
  return (
    <span className="flex flex-col items-start gap-0.5">
      <StatusPill status={c.status} />
      <Blocked c={c} />
      {text && text !== 'Closed' && text !== 'Cancelled' && (
        <span className={cx('max-w-[10rem] truncate text-[11px]', back ? 'font-semibold text-[var(--tt-danger)]' : 'text-fg-muted')} title={text}>{text}</span>
      )}
    </span>
  );
}

/** "Asha" or "Asha +2": the lead and how many more. */
const assigneeText = (c: QsCase) => {
  const list = c.assignees?.length ? c.assignees : c.assigned_to ? [c.assigned_to] : [];
  if (!list.length) return null;
  return list.length > 1 ? `${list[0].name} +${list.length - 1}` : list[0].name;
};

/** The register of one kind (NCR, snag list, safety observations), laid out like the client's Excel sheet. */
export function RegisterPage({ kind }: { kind: QsKind }) {
  const router = useRouter();
  const params = useSearchParams();
  const base = useQsBase();
  const access = useQsAccess();
  const label = KIND[kind];
  // Raise only with a right of this part (QUALITY_RAISE / SAFETY_RAISE or higher); the server refuses the rest.
  const canRaise = access.raise[PART_OF[kind]];

  const [view, setView] = React.useState<QsView>(() => (VIEWS.includes(params.get('view') as QsView) ? (params.get('view') as QsView) : access.view[PART_OF[kind]] ? 'all' : 'todo'));
  const urlSite = Number(params.get('site')) || null;
  const [siteId, setSiteId] = React.useState<number | null>(urlSite);
  const [status, setStatus] = React.useState<StatusFilter | null>((STATUS_FILTERS.find((s) => s.value === params.get('status'))?.value) ?? null);
  const [overdue, setOverdue] = React.useState(params.get('overdue') === '1');
  const [agencyId, setAgencyId] = React.useState<number | null>(null);
  const [category, setCategory] = React.useState<string | null>(null);
  const [subcategory, setSubcategory] = React.useState<string | null>(null);
  const [source, setSource] = React.useState<QsSource | null>(null);
  const [priority, setPriority] = React.useState<QsPriority | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [raising, setRaising] = React.useState(false);
  const [exporting, setExporting] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const sites = useAsync(() => api.sites(), []);
  // The person's own site is picked first (primary, else their only one) unless the link names a site. "To approve" stays
  // across sites: approvers are asked at other sites too. One site: shown as fixed text, never a filter, for the same reason.
  const siteList = sites.data?.sites || [];
  const single = siteList.length === 1 ? siteList[0] : null;
  const [sitesReady, setSitesReady] = React.useState(Boolean(urlSite));
  React.useEffect(() => {
    if (sitesReady || (!sites.data && !sites.error)) return;
    const first = firstSiteOf(sites.data);
    if (sites.data && siteList.length > 1 && first && view !== 'approve') setSiteId(first);
    setSitesReady(true);
  }, [sites.data, sites.error, sitesReady, siteList.length, view]);
  // Towers, agencies and lists of the picked site (or the only one).
  const metaSite = siteId ?? single?.id ?? null;
  const meta = useAsync(() => api.meta(metaSite), [metaSite], sitesReady);
  const list = useAsync(() => api.list({
    kind, view, status: status ?? undefined, overdue, site_id: siteId, party_id: agencyId, location_id: locationId, category, subcategory, source, priority, q: search || undefined, page, page_size: pageSize,
  }), [kind, view, status, overdue, siteId, agencyId, locationId, category, subcategory, source, priority, search, page, pageSize], sitesReady);

  const items = list.data?.items || [];
  const names = useLocationNames(items.map((i) => i.site.id));
  const siteOptions = siteFilterOptions(sites.data);
  const towers = meta.data?.layout.locations || [];
  const filtered = Boolean(siteId || status || overdue || agencyId || category || subcategory || source || priority || locationId || search);
  const multiSite = !siteId && siteList.length > 1;
  // Columns follow the kind's form: fields it shows, named as the organization named them.
  const km = meta.data?.kinds[kind] ?? null;
  const form = km?.form ?? null;
  const on = (k: 'source' | 'category' | 'subcategory' | 'priority' | 'work' | 'face' | 'action' | 'severity' | 'agency' | 'costs' | 'debit') => Boolean(form?.fields[k]?.on);
  const L = (k: Parameters<typeof fieldLabel>[1]) => fieldLabel(form, k);
  const cost = on('costs');
  // Safety kinds: the debit total of each record (with the debit field on).
  const debit = DEBIT_KINDS.includes(kind) && on('debit');
  const categories = km?.lists.category || [];
  // Sub-types of the picked type.
  const subtypes = category ? km?.lists.subcategory?.[category] || [] : [];
  const open = (c: QsCase) => router.push(`${base}/case/${c.id}`);
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const clear = () => { setSiteId(null); setStatus(null); setOverdue(false); setAgencyId(null); setCategory(null); setSubcategory(null); setSource(null); setPriority(null); setLocationId(null); setQ(''); setSearch(''); setPage(1); };
  const counts = list.data?.counts;

  const head = [
    { label: 'No.', className: 'w-32' }, { label: 'Date', className: 'w-24' }, { label: L('location') },
    ...(on('category') ? [{ label: L('category') }] : []), { label: 'Issue', className: 'min-w-[16rem]' },
    ...(on('priority') ? [{ label: L('priority'), className: 'w-24' }] : []),
    ...(on('work') ? [{ label: L('work') }] : []), ...(on('face') ? [{ label: L('face') }] : []),
    ...(on('severity') ? [{ label: L('severity') }] : []), ...(on('action') ? [{ label: L('action') }] : []),
    ...(on('agency') ? [{ label: L('agency') }] : []), { label: 'Assigned to' }, { label: 'Due', className: 'w-24' }, { label: 'Complied', className: 'w-24' },
    { label: 'Delay', className: 'w-16 text-right' }, ...(cost ? [{ label: L('costs'), className: 'text-right' }] : []),
    ...(debit ? [{ label: L('debit'), className: 'text-right' }] : []), { label: 'Status', className: 'w-36' },
  ];
  // Filters the export popup has no field for: carried along, by name.
  const extras: ExportExtra[] = [
    ...(agencyId ? [{ key: 'party_id' as const, value: agencyId, label: meta.data?.agencies.find((a) => a.id === agencyId)?.name || 'Agency' }] : []),
    ...(locationId ? [{ key: 'location_id' as const, value: locationId, label: towers.find((x) => x.id === locationId)?.name || 'Tower / area' }] : []),
    ...(category ? [{ key: 'category' as const, value: category, label: category }] : []),
    ...(subcategory ? [{ key: 'subcategory' as const, value: subcategory, label: subcategory }] : []),
    ...(search ? [{ key: 'q' as const, value: search, label: `“${search}”` }] : []),
  ];
  const optional = (['category', 'priority', 'work', 'face', 'severity', 'action', 'agency', 'costs'] as const).filter(on).length + (debit ? 1 : 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title={label.title} count={list.data?.total}
        actions={(
          <>
            <div className="max-w-full overflow-x-auto tt-scroll-hidden">
              <SegmentedControl<QsView> fitText value={view} onChange={(v) => reset(() => setView(v))}
                options={VIEWS.map((v) => ({ value: v, label: counts ? `${VIEW_LABEL[v]} · ${counts[v] ?? 0}` : VIEW_LABEL[v] }))} />
            </div>
            <SearchBox value={q} onChange={setQ} placeholder={`Search ${label.short === 'NCR' ? 'NCRs' : label.title.toLowerCase()}`} />
            <LeaderboardButton part={PART_OF[kind]} />
            <Btn variant="secondary" icon={Download} onClick={() => setExporting(true)} disabled={!sitesReady}>Export</Btn>
            {canRaise && <Btn icon={Plus} onClick={() => setRaising(true)} disabled={!sites.data}>{label.raise}</Btn>}
          </>
        )}>
        <div className="flex flex-wrap items-center gap-2">
          {single && (
            <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-bg-subtle px-3 text-xs font-semibold text-fg sm:text-sm" title="Your site">
              <MapPin className="h-3.5 w-3.5 text-fg-muted" />{siteName(single)}
            </span>
          )}
          {siteOptions.length > 1 && <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={siteOptions} onChange={(v) => reset(() => { setSiteId(v); setLocationId(null); setAgencyId(null); })} />}
          <TextFilter label="Status" allLabel="Any status" value={status} options={STATUS_FILTERS} onChange={(v) => reset(() => setStatus(v as StatusFilter | null))} />
          <button type="button" aria-pressed={overdue} onClick={() => reset(() => setOverdue(!overdue))}
            className={cx('inline-flex h-9 items-center rounded-lg border px-3 text-xs font-semibold transition-colors sm:text-sm', overdue ? 'border-[var(--tt-danger)] bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]' : 'border-line bg-surface text-fg hover:bg-bg-subtle')}>
            Overdue only
          </button>
          {(meta.data?.agencies.length || 0) > 0 && <SearchableFilterDropdown label={on('agency') ? L('agency') : 'Agency'} allLabel="All" value={agencyId} options={meta.data!.agencies.map((a) => ({ value: a.id, label: a.name }))} onChange={(v) => reset(() => setAgencyId(v))} />}
          {on('source') && <TextFilter label={L('source')} allLabel="Anyone" value={source} options={SOURCES.map((x) => ({ value: x, label: SOURCE_LABEL[x] }))} onChange={(v) => reset(() => setSource(v as QsSource | null))} />}
          {on('priority') && <TextFilter label={L('priority')} allLabel="Any" value={priority} options={PRIORITIES.map((x) => ({ value: x, label: PRIORITY_LABEL[x] }))} onChange={(v) => reset(() => setPriority(v as QsPriority | null))} />}
          {on('category') && categories.length > 0 && <TextFilter label={L('category')} allLabel="All" value={category} options={categories.map((c) => ({ value: c, label: c }))} onChange={(v) => reset(() => { setCategory(v); setSubcategory(null); })} />}
          {on('subcategory') && subtypes.length > 0 && <TextFilter label={L('subcategory')} allLabel="All" value={subcategory} options={subtypes.map((x) => ({ value: x, label: x }))} onChange={(v) => reset(() => setSubcategory(v))} />}
          {metaSite && towers.length > 0 && <TextFilter label="Tower / area" allLabel="All towers" value={locationId} options={towers.map((t) => ({ value: t.id, label: t.name }))} onChange={(v) => reset(() => setLocationId(v))} />}
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? (
          <div className="p-2"><TableSkeleton rows={8} columns={7} /></div>
        ) : !items.length ? (
          <EmptyState
            illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }}
            compact={filtered}
            title={filtered ? 'Nothing matches these filters' : view === 'todo' ? 'Nothing for you to fix' : view === 'approve' ? 'Nothing waiting for your approval' : view === 'raised' ? 'You have not raised any yet' : `No ${label.short === 'NCR' ? 'NCRs' : label.title.toLowerCase()} yet`}
            description={filtered ? 'Try fewer filters.' : canRaise ? `Spot something on site? ${label.raise} with a photo; the person assigned gets it right away.` : undefined}
            action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : canRaise ? { label: label.raise, onClick: () => setRaising(true) } : undefined}
          />
        ) : (
          <>
            <div className={cx('hidden min-h-0 flex-1 overflow-hidden transition-opacity md:block', list.loading && 'opacity-70')}>
              <Table head={head} minWidth={1060 + optional * 130}>
                {items.map((c) => (
                  <tr key={c.id} onClick={() => open(c)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                    <td className={cx(td, 'whitespace-nowrap font-semibold')}>
                      {c.number}
                      {c.source === 'client' && <span className="mt-0.5 block font-normal"><ClientMark source={c.source} clientRef={c.client_ref} /></span>}
                    </td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(c.issue_date)}</td>
                    <td className={td}>
                      <span className="block max-w-[14rem] truncate">{locationLabel(c.location, names[c.site.id])}</span>
                      {multiSite && <span className="block truncate text-[11px] text-fg-muted">{c.site.name}</span>}
                    </td>
                    {on('category') && (
                      <td className={td}>
                        <span className="block max-w-[10rem] truncate">{c.category || '—'}</span>
                        {c.subcategory && <span className="block max-w-[10rem] truncate text-[11px] text-fg-muted">{c.subcategory}</span>}
                      </td>
                    )}
                    <td className={td}>
                      <span className="flex items-center gap-2.5">
                        <Thumb src={c.thumb} type={c.thumb_type} />
                        <span className="line-clamp-2 min-w-0 text-xs text-fg sm:text-[13px]">{c.issue_excerpt || '—'}</span>
                      </span>
                    </td>
                    {on('priority') && <td className={td}><PriorityPill priority={c.priority} /></td>}
                    {on('work') && <td className={td}><span className="block max-w-[10rem] truncate">{c.work || '—'}</span></td>}
                    {on('face') && <td className={cx(td, 'whitespace-nowrap')}>{c.face || '—'}</td>}
                    {on('severity') && <td className={cx(td, 'whitespace-nowrap')}>{c.severity || '—'}</td>}
                    {on('action') && <td className={td}><span className="block max-w-[10rem] truncate">{c.action_required || '—'}</span></td>}
                    {on('agency') && <td className={td}><span className="block max-w-[10rem] truncate">{c.agency?.name || '—'}</span></td>}
                    <td className={td}><span className={cx('block max-w-[9rem] truncate', !assigneeText(c) && 'text-fg-muted')} title={(c.assignees?.length ?? 0) > 1 ? c.assignees.map((a) => a.name).join(', ') : assigneeText(c) ? undefined : OPEN_ASSIGNEE}>{assigneeText(c) || 'Open'}</span></td>
                    <td className={cx(td, 'whitespace-nowrap', c.overdue && 'font-semibold text-[var(--tt-danger)]')}>{shortDate(c.due_date)}</td>
                    <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(c.compliance_date)}</td>
                    <td className={cx(td, 'text-right')}><Delay days={c.delay_days} /></td>
                    {cost && <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{c.total_cost ? money(c.total_cost) : '—'}</td>}
                    {debit && <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{c.debit_total ? money(c.debit_total) : '—'}</td>}
                    <td className={td}><StatusCell c={c} /></td>
                  </tr>
                ))}
              </Table>
            </div>

            <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
              {items.map((c) => (
                <button key={c.id} type="button" onClick={() => open(c)} className="flex w-full gap-3 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                  <Thumb src={c.thumb} type={c.thumb_type} />
                  <span className="min-w-0 flex-1 space-y-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-fg">{c.number}</span>
                      <StatusPill status={c.status} />
                    </span>
                    {progressText(c.progress) && c.status !== 'closed' && c.status !== 'cancelled' && (
                      <span className={cx('block truncate text-[11px] font-semibold', c.progress?.step === 'fix' && c.progress.sent_back > 0 ? 'text-[var(--tt-danger)]' : 'text-fg')}>{progressText(c.progress)}</span>
                    )}
                    <Blocked c={c} />
                    {(c.source === 'client' || (on('priority') && (c.priority === 'high' || c.priority === 'critical'))) && (
                      <span className="flex flex-wrap items-center gap-1.5">
                        {on('priority') && (c.priority === 'high' || c.priority === 'critical') && <PriorityPill priority={c.priority} />}
                        <ClientMark source={c.source} clientRef={c.client_ref} />
                      </span>
                    )}
                    <span className="line-clamp-2 text-sm text-fg">{c.issue_excerpt || c.category || '—'}</span>
                    <span className="block truncate text-[11px] text-fg-muted">{locationLabel(c.location, names[c.site.id])}{c.category ? ` · ${c.category}` : ''}{c.subcategory ? ` · ${c.subcategory}` : ''}{on('severity') && c.severity ? ` · ${c.severity}` : ''}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-fg-muted">
                      <span>{assigneeText(c) || 'Open'}</span>
                      <span>· due {shortDate(c.due_date)}</span>
                      {debit && c.debit_total ? <span>· debit {money(c.debit_total)}</span> : null}
                      <LateBadge overdue={c.overdue} delay={c.delay_days} />
                    </span>
                  </span>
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

      {exporting && (
        <QsExportDialog part={PART_OF[kind]} kind={{ fixed: kind }} sites={sites.data} onClose={() => setExporting(false)}
          start={{ view, site_id: siteId, status, overdue, source, priority, extras }}
          labels={{ source: on('source') ? L('source') : null, priority: on('priority') ? L('priority') : null }} />
      )}
      {canRaise && <RaiseDrawer kind={kind} open={raising} sites={sites.data} defaultSiteId={siteId} onClose={() => setRaising(false)}
        onDone={() => { setRaising(false); void list.refetch(); }} />}
    </div>
  );
}
