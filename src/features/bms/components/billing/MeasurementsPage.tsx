'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Layers, Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/billing.api';
import type { Measurement, MeasurementStatus } from '../../api/billing.api';
import { MEASUREMENT_STATUS_LABEL } from '../../constants/billing.constants';
import { signed } from '../../constants/commercial.constants';
import { useUrlState } from '../commercial/parts';
import { PickOne } from '../ui';
import { AddMeasurementDrawer, ProposalsDrawer } from './AddMeasurementDrawer';
import { contractOptions, MeasurementStatusPill, sitesInReach, unitOf, workOf } from './parts';

const STATUSES: { value: MeasurementStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'submitted', label: MEASUREMENT_STATUS_LABEL.submitted },
  { value: 'draft', label: MEASUREMENT_STATUS_LABEL.draft },
  { value: 'certified', label: MEASUREMENT_STATUS_LABEL.certified },
  { value: 'rejected', label: MEASUREMENT_STATUS_LABEL.rejected },
];
const BILLED: { value: 'all' | 'yes' | 'no'; label: string }[] = [{ value: 'all', label: 'Any' }, { value: 'no', label: 'Not billed' }, { value: 'yes', label: 'Billed' }];

/** "+12.5 m³" for a correction, "12.5 m³" otherwise. */
export const qtyWithUnit = (m: Pick<Measurement, 'quantity' | 'kind' | 'item' | 'corrects_id'>) =>
  `${m.corrects_id ? signed(m.quantity) : signed(m.quantity).replace(/^\+/, '')} ${unitOf(m)}`.trim();

/** The measurement book: work done under contracts, waiting for certification, certified, billed or not. */
export function MeasurementsPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['site', 'contract', 'status', 'billed']);
  const siteId = Number(url.site) || null;
  const contractId = Number(url.contract) || null;
  const status = (STATUSES.some((s) => s.value === url.status) ? url.status : 'all') as MeasurementStatus | 'all';
  const billed = (url.billed === 'yes' || url.billed === 'no' ? url.billed : 'all') as 'all' | 'yes' | 'no';
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [adding, setAdding] = React.useState(false);
  const [fromWork, setFromWork] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const sites = useAsync(sitesInReach, []);
  const contracts = useAsync(() => contractOptions(siteId, { all: true }), [siteId]);
  const list = useAsync(() => api.measurements({ site_id: siteId, contract_id: contractId, status: status === 'all' ? null : status, billed: billed === 'all' ? null : billed, q: search || undefined, page, page_size: pageSize }),
    [siteId, contractId, status, billed, search, page, pageSize]);

  const set = (next: Parameters<typeof setUrl>[0]) => { setUrl(next); setPage(1); };
  const filtered = Boolean(siteId || contractId || status !== 'all' || billed !== 'all' || search);
  const clear = () => { set({ site: null, contract: null, status: null, billed: null }); setQ(''); setSearch(''); };
  const items = list.data?.items || [];
  const measure = Boolean(list.data?.can.measure);
  const siteList = sites.data || [];
  const multiSite = !siteId && siteList.length > 1;
  const open = (m: Measurement) => router.push(`${base}/measurements/${m.id}`);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Measurements" count={list.data?.total} subtitle="Work done under contracts, certified before it is billed"
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search number or item" />
            {measure && <Btn variant="secondary" icon={Layers} onClick={() => setFromWork(true)} className="h-10">From pours and stages</Btn>}
            {measure && <Btn icon={Plus} onClick={() => setAdding(true)} className="h-10 px-4">Add measurement</Btn>}
          </>
        )}>
        <div className="flex flex-wrap items-center gap-2">
          <PickOne<MeasurementStatus | 'all'> label="Status" value={status} options={STATUSES} onChange={(v) => set({ status: v === 'all' ? null : v })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {siteList.length > 1 && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={siteList.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))}
              onChange={(v) => set({ site: v, contract: null })} />
          )}
          {(contracts.data?.length || 0) > 0 && (
            <SearchableFilterDropdown label="Contract" allLabel="All contracts" value={contractId} options={(contracts.data || []).map((c) => ({ value: c.id, label: `${c.number} · ${c.party}` }))}
              onChange={(v) => set({ contract: v })} />
          )}
          <PickOne<'all' | 'yes' | 'no'> label="Billed" value={billed} options={BILLED} onChange={(v) => set({ billed: v === 'all' ? null : v })} />
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={7} /></div>
          : !items.length ? (
            <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
              title={filtered ? 'Nothing matches these filters' : 'No measurements yet'}
              description={filtered ? 'Try fewer filters.' : 'Measure work done under a contract. Pours and approved stages can be taken in a few taps.'}
              action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : measure ? { label: 'Add measurement', onClick: () => setAdding(true) } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={980} head={[
                  { label: 'No.', className: 'w-40' }, { label: 'Place' }, { label: 'Item or stage' }, { label: 'Quantity', className: 'w-32 text-right' },
                  { label: 'Work date', className: 'w-28' }, { label: 'Status', className: 'w-28' }, { label: 'Bill', className: 'w-36' },
                ]}>
                  {items.map((m) => (
                    <tr key={m.id} onClick={() => open(m)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                      <td className={cx(td, 'whitespace-nowrap font-semibold')}>
                        {m.number}
                        {m.corrects_id && <span className="block text-[11px] font-normal text-fg-muted">Correction</span>}
                      </td>
                      <td className={td}>
                        <span className="block max-w-[14rem] truncate">{m.place}</span>
                        {multiSite && <span className="block truncate text-[11px] text-fg-muted">{m.site.name}</span>}
                      </td>
                      <td className={td}>
                        <span className="block max-w-[18rem] truncate">{workOf(m)}</span>
                        <span className="block truncate text-[11px] text-fg-muted">{m.contract.number} · {m.contract.party.name}</span>
                      </td>
                      <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{qtyWithUnit(m)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{m.work_date ? shortDate(m.work_date) : '—'}</td>
                      <td className={td}><MeasurementStatusPill status={m.status} /></td>
                      <td className={td}>
                        {m.bill ? <Link href={`${base}/bills/${m.bill.id}`} onClick={(e) => e.stopPropagation()} className="font-semibold underline underline-offset-2">{m.bill.number}</Link>
                          : <span className="text-fg-muted">Not billed</span>}
                      </td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((m) => (
                  <button key={m.id} type="button" onClick={() => open(m)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-fg">{m.number}</span>
                      <MeasurementStatusPill status={m.status} />
                    </span>
                    <span className="text-sm font-semibold text-fg">{workOf(m)}</span>
                    <span className="text-[11px] text-fg-muted">{m.place} · <span className="font-semibold text-fg">{qtyWithUnit(m)}</span>{m.work_date ? ` · ${shortDate(m.work_date)}` : ''}</span>
                    <span className="text-[11px] text-fg-muted">{m.bill ? `In ${m.bill.number}` : 'Not billed'}</span>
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

      {measure && (
        <>
          <AddMeasurementDrawer open={adding} defaultSiteId={siteId} defaultContractId={contractId} onClose={() => setAdding(false)}
            onDone={(m) => { setAdding(false); showSuccess(`${m.number} sent to certify`); void list.refetch(); }} />
          <ProposalsDrawer open={fromWork} defaultSiteId={siteId} defaultContractId={contractId} onClose={() => setFromWork(false)}
            onDone={(n) => { setFromWork(false); showSuccess(n === 1 ? '1 measurement sent to certify' : `${n} measurements sent to certify`); void list.refetch(); }} />
        </>
      )}
    </div>
  );
}
