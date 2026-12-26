'use client';

import { LABOUR_ILLUSTRATIONS as ILL, LABOUR_VIEW_PERMS } from '../../constants/labour.constants';
import { useLabourSites } from '../../hooks/useLabourLists';
import React, { useEffect, useState } from 'react';
import { Download, GitMerge, Plus, Smartphone, PhoneOff } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import * as api from '../../api/labour.api';
import { LP } from '../../constants/labour.constants';
import { useLabourAccess } from '../../hooks/useLabourAccess';
import { usePagedList } from '../../hooks/usePagedList';
import type { Contractor, ContractorAppAccessResult } from '../../types/labour.types';
import { fmtDate } from '../../utils/format';
import { FilterBar, FilterGrid, FilterSelect, Gate, ListShell, PageHeader, Pill, SearchBox, primaryBtn, secondaryBtn, td, th, trClickCls } from '../shared/Primitives';
import { ContractorDrawer } from './ContractorDrawer';
import { APP_LOGIN_HINT } from './ContractorForm';
import { ContractorExportDialog } from './ContractorExportDialog';
import { MergeDialog } from './MergeDialog';

interface Filters extends Record<string, unknown> { search: string; status: string; siteId: number | null }
const INITIAL: Filters = { search: '', status: '', siteId: null };
const SKIP_REASON: Record<ContractorAppAccessResult['skipped'][number]['reason'], string> = { no_phone: 'no mobile number', inactive: 'inactive', merged: 'merged', not_found: 'not found' };

export function ContractorsPage() {
  const { enabled, canAny } = useLabourAccess();
  return <Gate enabled={enabled} allowed={canAny(LABOUR_VIEW_PERMS)} what="contractors"><Contractors /></Gate>;
}

function Contractors() {
  const { can, contractorLogin } = useLabourAccess();
  const canManage = can(LP.CONTRACTORS);
  // Rows are picked only to turn app login on or off.
  const canPick = canManage && contractorLogin;
  const { sites, all: allSites } = useLabourSites();
  const list = usePagedList<Contractor, Filters>((f, page, pageSize) => api.listContractors({ search: f.search || undefined, status: f.status || undefined, siteId: f.siteId ?? undefined, page, pageSize }), INITIAL);
  const [drawer, setDrawer] = useState<number | 'new' | null>(null);
  const [merge, setMerge] = useState<{ id: number; name: string } | null>(null);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [result, setResult] = useState<(ContractorAppAccessResult & { enabled: boolean }) | null>(null);
  useEffect(() => setSelected(new Set()), [list.rows]);
  const toggle = (id: number) => setSelected((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOnPage = list.rows.length > 0 && list.rows.every((c) => selected.has(c.id));
  const selectPage = () => setSelected(allOnPage ? new Set() : new Set(list.rows.map((c) => c.id)));
  const askAppAccess = (enabled: boolean) => {
    const ids = [...selected];
    setConfirm({
      title: enabled ? 'Turn on app login' : 'Turn off app login',
      body: <>{`${ids.length} contractor${ids.length === 1 ? '' : 's'} selected. `}{APP_LOGIN_HINT}</>,
      cta: enabled ? 'Turn on' : 'Turn off',
      run: async () => {
        try {
          const r = await api.setContractorsAppAccess(ids, enabled);
          if (r.skipped.length) setResult({ ...r, enabled });
          else showSuccess(`App login turned ${enabled ? 'on' : 'off'} for ${r.updated} contractor${r.updated === 1 ? '' : 's'}`);
          list.refetch();
        } catch (err) {
          showError(messageOf(err));
        }
      },
    });
  };
  const f = list.filters;
  const licenceLabel = (c: Contractor) => (c.clraLicenceNo ? `${c.clraLicenceNo}${c.clraValidTo ? ` · till ${fmtDate(c.clraValidTo)}` : ''}` : '—');

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <PageHeader title="Contractors" description="Labour contractors, their licences, documents and rates.">
        <button type="button" className={secondaryBtn} onClick={() => setExporting(true)}><Download className="h-3.5 w-3.5" aria-hidden />Export</button>
        {canManage && <button type="button" className={primaryBtn} onClick={() => setDrawer('new')}><Plus className="h-3.5 w-3.5" aria-hidden />Add contractor</button>}
      </PageHeader>
      <FilterBar>
        <SearchBox value={list.searchInput} onChange={list.setSearchInput} placeholder="Search name, code, GSTIN…" />
        <FilterGrid>
          <SearchableFilterDropdown label="Site" allLabel="All sites" value={f.siteId} options={sites} onChange={(siteId) => list.update({ siteId })} className="md:w-44" />
          <FilterSelect label="Status" value={f.status} onChange={(status) => list.update({ status })} anyLabel="Any status" options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'merged', label: 'Merged' }]} />
        </FilterGrid>
      </FilterBar>
      {canPick && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg-subtle px-3 py-2">
          <span className="text-xs font-semibold text-fg">{selected.size} selected</span>
          <button type="button" className={primaryBtn} onClick={() => askAppAccess(true)}><Smartphone className="h-3.5 w-3.5" aria-hidden />Turn on app login</button>
          <button type="button" className={secondaryBtn} onClick={() => askAppAccess(false)}><PhoneOff className="h-3.5 w-3.5" aria-hidden />Turn off app login</button>
          <button type="button" className="ml-auto text-xs font-semibold text-fg-muted hover:text-fg" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}
      {canPick && selected.size === 0 && list.rows.length > 0 && (
        <p className="flex items-center gap-1.5 text-[11px] text-fg-muted sm:text-xs"><Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden />Tick contractors to turn their app login on or off.</p>
      )}
      <ListShell loading={list.initialLoading} fetching={list.fetching} error={list.error} empty={list.rows.length === 0} hasFilters={list.hasActiveFilters} onClear={list.clear}
        emptyIllustration={ILL.contractors} emptyTitle="No contractors yet" emptyText="Add a contractor to start registering labour." emptyAction={canManage ? { label: 'Add contractor', onClick: () => setDrawer('new') } : undefined}
        page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize}>
        <table className="hidden w-full border-separate border-spacing-0 md:table">
          <thead className="sticky top-0 z-10"><tr>{canPick && <th className={cx(th, 'w-10')}><input type="checkbox" className="h-4 w-4 accent-[var(--tt-primary)]" aria-label="Select this page" checked={allOnPage} onChange={selectPage} /></th>}<th className={th}>Contractor</th><th className={th}>Contact</th><th className={cx(th, 'hidden lg:table-cell')}>CLRA licence</th><th className={cx(th, 'text-right')}>Labourers</th>{contractorLogin && <th className={th}>App login</th>}<th className={th}>Status</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {list.rows.map((c) => (
              <tr key={c.id} tabIndex={0} onClick={() => setDrawer(c.id)} onKeyDown={(e) => e.key === 'Enter' && setDrawer(c.id)} className={cx(trClickCls, selected.has(c.id) && 'bg-bg-subtle/60')}>
                {canPick && <td className={td} onClick={(e) => e.stopPropagation()}><input type="checkbox" className="h-4 w-4 accent-[var(--tt-primary)]" aria-label={`Select ${c.legalName}`} checked={selected.has(c.id)} onChange={() => toggle(c.id)} onKeyDown={(e) => e.stopPropagation()} /></td>}
                <td className={td}><div className="font-semibold text-fg">{c.legalName}</div><div className="text-[11px] text-fg-muted">{[c.code, c.tradeName].filter(Boolean).join(' · ')}</div></td>
                <td className={td}>{[c.contactPerson, c.phone].filter(Boolean).join(' · ') || '—'}</td>
                <td className={cx(td, 'hidden lg:table-cell')}>{licenceLabel(c)}</td>
                <td className={cx(td, 'text-right tabular-nums')}>{c.labourCount}</td>
                {contractorLogin && <td className={td}>{c.appAccess ? <Pill tone="dark">On</Pill> : <span className="text-fg-muted">Off</span>}</td>}
                <td className={td}><Pill tone={c.status === 'active' ? 'good' : 'neutral'}>{c.status}</Pill></td>
                <td className={cx(td, 'text-right')}>
                  {canManage && c.status === 'active' && <button type="button" onClick={(e) => { e.stopPropagation(); setMerge({ id: c.id, name: c.tradeName || c.legalName }); }} className={cx(secondaryBtn, 'h-8')}><GitMerge className="h-3.5 w-3.5" aria-hidden />Merge</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid gap-2 p-3 md:hidden">
          {list.rows.map((c) => (
            <div key={c.id} className={cx('flex items-stretch overflow-hidden rounded-xl border border-line', selected.has(c.id) && 'bg-bg-subtle/60')}>
              {canPick && <label className="flex w-11 shrink-0 cursor-pointer items-center justify-center"><input type="checkbox" className="h-5 w-5 accent-[var(--tt-primary)]" aria-label={`Select ${c.legalName}`} checked={selected.has(c.id)} onChange={() => toggle(c.id)} /></label>}
              <button type="button" onClick={() => setDrawer(c.id)} className="min-w-0 flex-1 p-3 text-left active:bg-bg-subtle">
                <div className="flex items-start justify-between gap-2"><span className="font-semibold text-fg">{c.legalName}</span><Pill tone={c.status === 'active' ? 'good' : 'neutral'}>{c.status}</Pill></div>
                <div className="mt-0.5 text-xs text-fg-muted">{c.labourCount ?? 0} labourers · {c.phone || 'No phone'}{contractorLogin && c.appAccess ? ' · App login on' : ''}</div>
              </button>
            </div>
          ))}
        </div>
      </ListShell>
      <ContractorDrawer open={drawer !== null} id={drawer} onClose={() => setDrawer(null)} canManage={canManage} onChanged={list.refetch} onMerge={(c) => { setDrawer(null); setMerge(c); }} onCreated={(id) => setDrawer(id)} />
      {exporting && <ContractorExportDialog sites={sites} allSites={allSites} defaults={{ siteId: f.siteId, status: f.status }} onClose={() => setExporting(false)} />}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
      {result && (
        <Dialog open onClose={() => setResult(null)} title={`App login turned ${result.enabled ? 'on' : 'off'}`}
          footer={<button type="button" className={primaryBtn} onClick={() => setResult(null)}>Done</button>}>
          <div className="space-y-3 text-xs sm:text-sm">
            <p className="text-fg">{result.updated} contractor{result.updated === 1 ? '' : 's'} updated. {result.skipped.length} skipped:</p>
            <ul className="divide-y divide-line rounded-lg border border-line">
              {result.skipped.map((x) => {
                const row = list.rows.find((c) => c.id === x.id);
                return <li key={x.id} className="flex items-center justify-between gap-3 px-3 py-2"><span className="min-w-0 truncate font-semibold text-fg">{x.code || row?.code || `#${x.id}`}{row ? <span className="font-normal text-fg-muted"> · {row.legalName}</span> : null}</span><span className="shrink-0 text-fg-muted">{SKIP_REASON[x.reason] || x.reason}</span></li>;
              })}
            </ul>
          </div>
        </Dialog>
      )}
      {merge && <MergeDialog source={merge} onClose={() => setMerge(null)} onMerged={() => { setMerge(null); list.refetch(); }} />}
    </div>
  );
}
