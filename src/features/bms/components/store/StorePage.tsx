'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownToLine, ArrowRightLeft, ArrowUpFromLine, Calculator, PackageMinus, Undo2, RotateCcw } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import { inputCls, TextFilter } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/materials.api';
import type { Entry, EntryKind, Stock, TxnKindFilter } from '../../api/materials.api';
import { qtyText } from '../../constants/commercial.constants';
import { ENTRY_KINDS, ENTRY_LABEL, TXN_FILTERS } from '../../constants/materials.constants';
import { red } from '../billing/parts';
import { SitePicker, useUrlState } from '../commercial/parts';
import { EntryDrawer } from './EntryDrawer';
import { partyText, signedQty, TxnKindTag, withUnit } from './parts';

type View = 'stock' | 'register';

const ICON: Record<EntryKind, LucideIcon> = {
  inward: ArrowDownToLine, issue: ArrowUpFromLine, return: Undo2, transfer: ArrowRightLeft, wastage: PackageMinus, adjust: Calculator,
};

/** Stock of every material at the site; a balance at or below zero is red. Click a row to see its register. */
function StockTable({ items, onPick }: { items: Stock[]; onPick: (materialId: number) => void }) {
  if (!items.length) {
    return <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="No materials yet" description="Add materials in BMS settings › Materials, then record what comes in." />;
  }
  return (
    <>
      <div className="hidden min-h-0 flex-1 overflow-hidden md:block">
        <Table minWidth={900} head={[
          { label: 'Material' }, { label: 'In stock', className: 'w-36 text-right' }, { label: 'Received', className: 'w-28 text-right' }, { label: 'Given', className: 'w-28 text-right' },
          { label: 'Taken back', className: 'w-28 text-right' }, { label: 'Wasted', className: 'w-28 text-right' }, { label: 'Last in', className: 'w-28' },
        ]}>
          {items.map((s) => {
            const moved = s.transferred_in || s.transferred_out || s.adjusted;
            return (
              <tr key={s.material_id} onClick={() => onPick(s.material_id)} className="cursor-pointer transition-colors hover:bg-bg-subtle/50">
                <td className={td}>
                  <span className="block font-semibold">{s.material.name}</span>
                  <span className="block text-[11px] text-fg-muted">{s.material.code}</span>
                </td>
                <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>
                  <span className={cx('font-bold', s.balance <= 0 && red)}>{withUnit(s.balance, s.material.unit)}</span>
                  {moved ? (
                    <span className="block text-[11px] font-normal text-fg-muted">
                      {[s.transferred_in ? `+${qtyText(s.transferred_in)} from sites` : '', s.transferred_out ? `−${qtyText(s.transferred_out)} to sites` : '', s.adjusted ? `count ${s.adjusted > 0 ? '+' : '−'}${qtyText(Math.abs(s.adjusted))}` : ''].filter(Boolean).join(' · ')}
                    </span>
                  ) : null}
                </td>
                <td className={cx(td, 'text-right tabular-nums')}>{qtyText(s.received)}</td>
                <td className={cx(td, 'text-right tabular-nums')}>{qtyText(s.issued)}</td>
                <td className={cx(td, 'text-right tabular-nums')}>{qtyText(s.returned)}</td>
                <td className={cx(td, 'text-right tabular-nums')}>{qtyText(s.wasted)}</td>
                <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{s.last_inward ? shortDate(s.last_inward) : '—'}</td>
              </tr>
            );
          })}
        </Table>
      </div>
      <div className="min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden">
        {items.map((s) => (
          <button key={s.material_id} type="button" onClick={() => onPick(s.material_id)} className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-fg">{s.material.name}</span>
              <span className="block text-[11px] text-fg-muted">In {qtyText(s.received)} · given {qtyText(s.issued)} · back {qtyText(s.returned)}</span>
            </span>
            <span className={cx('whitespace-nowrap text-sm font-bold tabular-nums', s.balance <= 0 ? red : 'text-fg')}>{withUnit(s.balance, s.material.unit)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

/** The register: every entry at the site, newest first, with filters. Click a row to open the entry. */
function Register({ siteId, meta, materialId, setMaterialId, version }: {
  siteId: number; meta: api.StoreMeta; materialId: number | null; setMaterialId: (v: number | null) => void; version: number;
}) {
  const router = useRouter();
  const base = useQsBase();
  const [kind, setKind] = React.useState<TxnKindFilter | null>(null);
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [withVoid, setWithVoid] = React.useState(false);
  const [q, setQ] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(20);
  React.useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPage(1); }, 300); return () => clearTimeout(t); }, [q]);
  React.useEffect(() => setPage(1), [materialId]);

  const list = useAsync(() => api.txns({ site_id: siteId, material_id: materialId, kind, party_id: partyId, from: from || null, to: to || null, with_void: withVoid, q: search || undefined, page, page_size: pageSize }),
    [siteId, materialId, kind, partyId, from, to, withVoid, search, page, pageSize, version]);
  const reset = (fn: () => void) => { fn(); setPage(1); };
  const clear = () => { setMaterialId(null); setKind(null); setPartyId(null); setFrom(''); setTo(''); setWithVoid(false); setQ(''); setSearch(''); setPage(1); };
  const filtered = Boolean(materialId || kind || partyId || from || to || withVoid || search);
  const items = list.data?.items || [];
  const parties = [...(meta.contractors || []), ...(meta.suppliers || []), ...(meta.customers || [])].filter((p, i, all) => all.findIndex((x) => x.id === p.id) === i);
  const materials = (meta.stock || []).map((s) => s.material);
  const open = (t: Entry) => router.push(`${base}/store/${t.id}`);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={q} onChange={setQ} placeholder="Search number, challan, vehicle" />
        <SearchableFilterDropdown label="Material" allLabel="All materials" value={materialId} options={materials.map((m) => ({ value: m.id, label: m.name }))} onChange={(v) => reset(() => setMaterialId(v))} />
        <TextFilter label="What" allLabel="All entries" value={kind} options={TXN_FILTERS} onChange={(v) => reset(() => setKind(v as TxnKindFilter | null))} />
        {parties.length > 0 && <SearchableFilterDropdown label="Company" allLabel="All companies" value={partyId} options={parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => reset(() => setPartyId(v))} />}
        <label className="flex items-center gap-1.5 text-xs text-fg-muted">From
          <input type="date" value={from} max={to || undefined} onChange={(e) => reset(() => setFrom(e.target.value))} aria-label="From date" className={cx(inputCls(), 'h-9 w-auto')} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-fg-muted">To
          <input type="date" value={to} min={from || undefined} onChange={(e) => reset(() => setTo(e.target.value))} aria-label="To date" className={cx(inputCls(), 'h-9 w-auto')} />
        </label>
        <Switch label="Show void" checked={withVoid} onChange={(v) => reset(() => setWithVoid(v))} />
        {filtered && <Btn variant="ghost" icon={RotateCcw} onClick={clear}>Clear</Btn>}
      </div>
      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}
      <Panel>
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={8} columns={7} /></div>
          : !items.length ? (
            <EmptyState compact={filtered} illustration={filtered ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }}
              title={filtered ? 'Nothing matches these filters' : 'No entries yet'} description={filtered ? 'Try fewer filters.' : 'Record what comes in and what goes out.'}
              action={filtered ? { label: 'Clear filters', onClick: clear, variant: 'link' } : undefined} />
          ) : (
            <>
              <div className={cx('hidden min-h-0 flex-1 overflow-hidden md:block', list.loading && 'opacity-70')}>
                <Table minWidth={1120} head={[
                  { label: 'No.', className: 'w-40' }, { label: 'Date', className: 'w-28' }, { label: 'What', className: 'w-36' }, { label: 'Material' },
                  { label: 'Quantity', className: 'w-36 text-right' }, { label: 'Company / site' }, { label: 'Where' }, { label: 'Challan', className: 'w-32' },
                ]}>
                  {items.map((t) => {
                    const isVoid = t.status === 'void';
                    return (
                      <tr key={t.id} onClick={() => open(t)} className={cx('cursor-pointer transition-colors hover:bg-bg-subtle/50', isVoid && 'text-fg-muted')}>
                        <td className={cx(td, 'whitespace-nowrap font-semibold', isVoid && 'line-through')}>{t.number}</td>
                        <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(t.txn_date)}</td>
                        <td className={td}><TxnKindTag kind={t.kind} void={isVoid} /></td>
                        <td className={td}><span className="block max-w-[16rem] truncate">{t.material.name}</span></td>
                        <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums', isVoid && 'line-through')}>{signedQty(t)}</td>
                        <td className={td}><span className="block max-w-[16rem] truncate">{partyText(t)}</span></td>
                        <td className={td}><span className="block max-w-[14rem] truncate">{t.place || '—'}</span></td>
                        <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{t.challan_no || '—'}</td>
                      </tr>
                    );
                  })}
                </Table>
              </div>
              <div className={cx('min-h-0 flex-1 divide-y divide-line overflow-y-auto md:hidden', list.loading && 'opacity-70')}>
                {items.map((t) => (
                  <button key={t.id} type="button" onClick={() => open(t)} className="flex w-full flex-col gap-1 px-3.5 py-3 text-left hover:bg-bg-subtle/50">
                    <span className="flex items-center justify-between gap-2">
                      <span className={cx('truncate text-xs font-bold text-fg', t.status === 'void' && 'line-through')}>{t.number} · {shortDate(t.txn_date)}</span>
                      <TxnKindTag kind={t.kind} void={t.status === 'void'} />
                    </span>
                    <span className="flex items-center justify-between gap-2 text-sm">
                      <span className="truncate font-semibold text-fg">{t.material.name}</span>
                      <span className="whitespace-nowrap font-semibold tabular-nums text-fg">{signedQty(t)}</span>
                    </span>
                    <span className="text-[11px] text-fg-muted">{partyText(t)}{t.place ? ` · ${t.place}` : ''}</span>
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
    </>
  );
}

/** Site store: stock of each material and the register of entries; the six entry buttons for store people. */
export function StorePage() {
  const [url, setUrl] = useUrlState(['site', 'view', 'material']);
  const siteId = Number(url.site) || null;
  const view: View = url.view === 'register' ? 'register' : 'stock';
  const materialId = Number(url.material) || null;
  const [making, setMaking] = React.useState<EntryKind | null>(null);
  const [version, setVersion] = React.useState(0);
  // Kept with the site it was asked for, so a slow answer for another site never shows.
  const meta = useAsync(async () => ({ siteId, data: await api.storeMeta(siteId) }), [siteId]);
  const m = meta.data?.siteId === siteId ? meta.data.data : null;
  const sites = meta.data?.data.sites || [];
  const ready = Boolean(siteId && m?.stock);
  const canRecord = Boolean(m?.can.record);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Site store" subtitle="Stock at the site, and every material in and out"
        actions={ready ? <SegmentedControl<View> fitText value={view} onChange={(v) => setUrl({ view: v === 'stock' ? null : v })} options={[{ value: 'stock', label: 'Stock' }, { value: 'register', label: 'Register' }]} /> : undefined}>
        <SitePicker sites={sites} value={siteId} loading={meta.loading && !meta.data} onChange={(id) => setUrl({ site: id, material: null })} />
        {ready && canRecord && (
          <div className="flex flex-wrap gap-2">
            {ENTRY_KINDS.map((k) => (
              <Btn key={k} variant={k === 'inward' || k === 'issue' ? 'primary' : 'secondary'} icon={ICON[k]} onClick={() => setMaking(k)} className="h-10">{ENTRY_LABEL[k]}</Btn>
            ))}
          </div>
        )}
      </PageHead>

      {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}

      {!siteId ? (
        !meta.loading && meta.data && (
          <Panel>
            <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title={sites.length ? 'Pick a site' : 'No sites'}
              description={sites.length ? 'The store is kept per site.' : 'No sites are assigned to you.'} />
          </Panel>
        )
      ) : !ready ? (
        meta.error ? null : meta.loading || !m ? <Panel><div className="p-2"><TableSkeleton rows={8} columns={7} /></div></Panel>
          : <Panel><EmptyState title="Site not available" description="This site is not assigned to you." /></Panel>
      ) : view === 'stock' ? (
        <Panel><StockTable items={m!.stock!} onPick={(id) => setUrl({ view: 'register', material: id })} /></Panel>
      ) : (
        <Register siteId={siteId} meta={m!} materialId={materialId} setMaterialId={(v) => setUrl({ material: v })} version={version} />
      )}

      {ready && canRecord && making && (
        <EntryDrawer open kind={making} siteId={siteId!} meta={m!} onClose={() => setMaking(null)}
          onDone={(d) => { setMaking(null); showSuccess(`${d.number} saved`); setVersion((v) => v + 1); void meta.refetch(); }} />
      )}
    </div>
  );
}
