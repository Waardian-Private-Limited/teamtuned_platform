'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Plus } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as api from '../../api/commercial.api';
import type { Contract, ContractStatus, Direction } from '../../api/commercial.api';
import { CONTRACT_STATUS_LABEL, DIRECTION_LABEL, inr, MODE_LABEL } from '../../constants/commercial.constants';
import { BoxTile } from '../pours/parts';
import { PickOne } from '../ui';
import { ContractStatusPill, useUrlState } from './parts';

const STATUSES: { value: ContractStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'draft', label: CONTRACT_STATUS_LABEL.draft }, { value: 'active', label: CONTRACT_STATUS_LABEL.active }, { value: 'closed', label: CONTRACT_STATUS_LABEL.closed },
];

/** Contracts at the sites: what we bill clients and what contractors bill us. Click a row to open the contract. */
export function ContractsPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['site', 'dir', 'status']);
  const siteId = Number(url.site) || null;
  const dir: Direction = url.dir === 'payable' ? 'payable' : 'receivable';
  const status = (STATUSES.some((s) => s.value === url.status) ? url.status : 'all') as ContractStatus | 'all';
  const [q, setQ] = React.useState('');

  const meta = useAsync(() => api.meta(), []);
  const sites = meta.data?.sites || [];
  const list = useAsync(() => api.contracts({ site_id: siteId, status: status === 'all' ? null : status }), [siteId, status]);
  const all = list.data?.items || [];
  const count = (d: Direction) => all.filter((c) => c.direction === d).length;
  const term = q.trim().toLowerCase();
  const items = all.filter((c) => c.direction === dir && (!term || `${c.number} ${c.title} ${c.party.name}`.toLowerCase().includes(term)));
  const manage = Boolean(list.data?.can.manage);
  const showWorth = items.some((c) => c.worth_total !== undefined && c.worth_total !== null);
  const multiSite = !siteId && sites.length > 1;
  const open = (c: Contract) => router.push(`${base}/contracts/${c.id}`);
  const create = () => router.push(`${base}/contracts/new?${new URLSearchParams({ dir, ...(siteId ? { site: String(siteId) } : {}) })}`);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Contracts" count={list.data ? items.length : undefined} subtitle="Client and contractor contracts, with what the work done is worth"
        actions={(
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search number, title, company" />
            {manage && <Btn icon={Plus} onClick={create} className="h-10 px-4">New contract</Btn>}
          </>
        )}>
        <div className="flex gap-2">
          {(['receivable', 'payable'] as Direction[]).map((d) => (
            <BoxTile key={d} label={DIRECTION_LABEL[d]} active={dir === d} count={list.data ? count(d) : null} onClick={() => setUrl({ dir: d === 'receivable' ? null : d })} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PickOne<ContractStatus | 'all'> label="Status" value={status} options={STATUSES} onChange={(v) => setUrl({ status: v === 'all' ? null : v })} />
          {sites.length > 1 && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" value={siteId} options={sites.map((s) => ({ value: s.id, label: s.code ? `${s.name} (${s.code})` : s.name }))}
              onChange={(v) => setUrl({ site: v })} />
          )}
        </div>
      </PageHead>

      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={6} /></div>
          : !items.length ? (
            <EmptyState illustration={term ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} compact={Boolean(term)}
              title={term ? 'Nothing matches' : dir === 'receivable' ? 'No client contracts here' : 'No contractor contracts here'}
              description={term ? 'Try another word.' : dir === 'receivable' ? 'A contract with the client or buyer: what we bill them for.' : 'A contract with a contractor, supplier, consultant or lab: what they bill us for.'}
              action={!term && manage ? { label: 'New contract', onClick: create } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={900} head={[
                  { label: 'No.', className: 'w-40' }, { label: 'Title' }, { label: 'Company' }, { label: 'Paid', className: 'w-28' },
                  { label: 'Status', className: 'w-28' }, ...(showWorth ? [{ label: 'Worth so far', className: 'w-36 text-right' }] : []),
                ]}>
                  {items.map((c) => (
                    <tr key={c.id} onClick={() => open(c)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                      <td className={cx(td, 'whitespace-nowrap font-semibold')}>{c.number}</td>
                      <td className={td}>
                        <span className="block max-w-[20rem] truncate">{c.title}</span>
                        {multiSite && <span className="block truncate text-[11px] text-fg-muted">{c.site.name}</span>}
                      </td>
                      <td className={td}><span className="block max-w-[14rem] truncate">{c.party.name}</span></td>
                      <td className={td}>{MODE_LABEL[c.billing_mode]}</td>
                      <td className={td}><ContractStatusPill status={c.status} /></td>
                      {showWorth && <td className={cx(td, 'text-right font-semibold tabular-nums')}>{inr(c.worth_total)}</td>}
                    </tr>
                  ))}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((c) => (
                  <button key={c.id} type="button" onClick={() => open(c)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-bold text-fg">{c.number}</span>
                      <ContractStatusPill status={c.status} />
                    </span>
                    <span className="text-sm font-semibold text-fg">{c.title}</span>
                    <span className="text-[11px] text-fg-muted">{c.party.name} · {MODE_LABEL[c.billing_mode]}{multiSite ? ` · ${c.site.name}` : ''}</span>
                  </button>
                ))}
              </div>
            </>
          )}
      </Panel>
    </div>
  );
}
