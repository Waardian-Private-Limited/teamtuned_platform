'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Plus, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/billing.api';
import type { Bill, BillStatusFilter } from '../../api/billing.api';
import type { Direction } from '../../api/commercial.api';
import { BILL_DIRECTION_LABEL, BILL_STATUS_LABEL } from '../../constants/billing.constants';
import { inr } from '../../constants/commercial.constants';
import { useUrlState } from '../commercial/parts';
import { BoxTile } from '../pours/parts';
import { PickOne } from '../ui';
import { BillFormDrawer } from './BillFormDrawer';
import { BillStatusPill } from './parts';

const STATUSES: { value: BillStatusFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'draft', label: BILL_STATUS_LABEL.draft },
  { value: 'submitted', label: BILL_STATUS_LABEL.submitted },
  { value: 'open', label: 'Open (to be paid)' },
  { value: 'approved', label: BILL_STATUS_LABEL.approved },
  { value: 'certified', label: BILL_STATUS_LABEL.certified },
  { value: 'paid', label: BILL_STATUS_LABEL.paid },
  { value: 'void', label: BILL_STATUS_LABEL.void },
];

/** RA bills both ways: to customers and from contractors. Click a row to open the bill. */
export function BillsPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['dir', 'status', 'site', 'contract']);
  const dir: Direction = url.dir === 'payable' ? 'payable' : 'receivable';
  const status = (STATUSES.some((s) => s.value === url.status) ? url.status : 'all') as BillStatusFilter | 'all';
  const siteId = Number(url.site) || null;
  const contractId = Number(url.contract) || null;
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  const [making, setMaking] = React.useState(false);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);

  const form = useAsync(() => api.billForm(), []);
  const list = useAsync(() => api.bills({ direction: dir, status: status === 'all' ? null : status, site_id: siteId, contract_id: contractId, q: search || undefined, page, page_size: pageSize }),
    [dir, status, siteId, contractId, search, page, pageSize]);

  const set = (next: Parameters<typeof setUrl>[0]) => { setUrl(next); setPage(1); };
  const items = list.data?.items || [];
  const canBill = Boolean(list.data?.can.bill);
  const siteList = form.data?.sites || [];
  const contractList = (form.data?.contracts || []).filter((c) => c.direction === dir && (!siteId || c.site_id === siteId));
  const filtered = Boolean(status !== 'all' || siteId || contractId || search);
  const clear = () => { set({ status: null, site: null, contract: null }); setQ(''); setSearch(''); };
  const multiSite = !siteId && siteList.length > 1;
  const open = (b: Bill) => router.push(`${base}/bills/${b.id}`);
  const statuses = dir === 'payable' ? STATUSES.filter((s) => s.value !== 'certified') : STATUSES;
  const paidWord = dir === 'receivable' ? 'Received' : 'Paid';

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Bills" count={list.data?.total} subtitle="RA bills to customers and from contractors"
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search number or company" />
            {canBill && <Btn icon={Plus} onClick={() => setMaking(true)} className="h-10 px-4">New bill</Btn>}
          </>
        )}>
        <div className="flex gap-2">
          {(['receivable', 'payable'] as Direction[]).map((d) => (
            <BoxTile key={d} label={BILL_DIRECTION_LABEL[d]} active={dir === d} count={dir === d ? list.data?.total ?? null : null}
              onClick={() => set({ dir: d === 'receivable' ? null : d, contract: null, status: d === 'payable' && status === 'certified' ? null : url.status })} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PickOne<BillStatusFilter | 'all'> label="Status" value={status} options={statuses} onChange={(v) => set({ status: v === 'all' ? null : v })} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {siteList.length > 1 && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={siteList.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))}
              onChange={(v) => set({ site: v, contract: null })} />
          )}
          {contractList.length > 0 && (
            <SearchableFilterDropdown label="Contract" allLabel="All contracts" value={contractId} options={contractList.map((c) => ({ value: c.id, label: `${c.number} · ${c.party.name}` }))}
              onChange={(v) => set({ contract: v })} />
          )}
          {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={9} /></div>
          : !items.length ? (
            <EmptyState illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={filtered}
              title={filtered ? 'Nothing matches these filters' : dir === 'receivable' ? 'No bills to customers yet' : 'No bills from contractors yet'}
              description={filtered ? 'Try fewer filters.' : 'A bill takes the certified measurements of a contract that are not billed yet.'}
              action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : canBill ? { label: 'New bill', onClick: () => setMaking(true) } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={1080} head={[
                  { label: 'No.', className: 'w-40' }, { label: 'RA', className: 'w-14' }, { label: dir === 'receivable' ? 'Customer' : 'Contractor' }, { label: 'Contract' },
                  { label: 'Bill date', className: 'w-28' }, { label: 'Net', className: 'w-32 text-right' }, { label: paidWord, className: 'w-32 text-right' },
                  { label: 'Due', className: 'w-32 text-right' }, { label: 'Status', className: 'w-28' },
                ]}>
                  {items.map((b) => (
                    <tr key={b.id} onClick={() => open(b)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                      <td className={cx(td, 'whitespace-nowrap font-semibold')}>
                        {b.number}
                        {b.their_number && <span className="block text-[11px] font-normal text-fg-muted">Their {b.their_number}</span>}
                      </td>
                      <td className={cx(td, 'tabular-nums')}>{b.ra_no}</td>
                      <td className={td}>
                        <span className="block max-w-[14rem] truncate">{b.party.name}</span>
                        {multiSite && <span className="block truncate text-[11px] text-fg-muted">{b.site.name}</span>}
                      </td>
                      <td className={td}><span className="block max-w-[14rem] truncate">{b.contract.number}</span><span className="block max-w-[14rem] truncate text-[11px] text-fg-muted">{b.contract.title}</span></td>
                      <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(b.bill_date)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{inr(b.totals.net)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{inr(b.paid)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right tabular-nums', b.status !== 'void' && b.due > 0 && 'font-semibold')}>{b.status === 'void' ? '—' : inr(b.due)}</td>
                      <td className={td}><BillStatusPill status={b.status} /></td>
                    </tr>
                  ))}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((b) => (
                  <button key={b.id} type="button" onClick={() => open(b)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-fg">{b.number} · RA {b.ra_no}</span>
                      <BillStatusPill status={b.status} />
                    </span>
                    <span className="text-sm font-semibold text-fg">{b.party.name}</span>
                    <span className="text-[11px] text-fg-muted">{b.contract.number} · {shortDate(b.bill_date)}</span>
                    <span className="text-[11px] text-fg-muted">Net <span className="font-semibold text-fg">{inr(b.totals.net)}</span>{b.status !== 'void' ? ` · due ${inr(b.due)}` : ''}</span>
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

      {canBill && (
        <BillFormDrawer open={making} defaultSiteId={siteId} defaultContractId={contractId} onClose={() => setMaking(false)}
          onDone={(b) => { setMaking(false); router.push(`${base}/bills/${b.id}`); }} />
      )}
    </div>
  );
}
