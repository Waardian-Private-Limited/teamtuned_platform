'use client';

import React from 'react';
import { Download, Pencil, Plus, RotateCcw, Trash2, Upload } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, IconBtn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import * as api from '../../api/commercial.api';
import type { BoqItem } from '../../api/commercial.api';
import { inr, qtyText, sourceText } from '../../constants/commercial.constants';
import { BoqImportDrawer } from './BoqImportDrawer';
import { BoqItemDrawer } from './BoqItemDrawer';
import { exportBoq } from './boqExcel';
import { SitePicker, Tag, useUrlState } from './parts';

/**
 * The BOQ of a site: item number, what the work is, unit, rate, estimate quantity (from Estimates) and amount, and where
 * the done quantity comes from. Add or edit items in a drawer, remove and bring back, import from and export to Excel.
 */
export function BoqPage() {
  const [url, setUrl] = useUrlState(['site']);
  const siteId = Number(url.site) || null;
  const [q, setQ] = React.useState('');
  const [showRemoved, setShowRemoved] = React.useState(false);
  const [editing, setEditing] = React.useState<BoqItem | 'new' | null>(null);
  const [importing, setImporting] = React.useState(false);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  /** Items removed here, so they can be brought back without leaving the page. */
  const [removedHere, setRemovedHere] = React.useState<BoqItem[]>([]);

  const meta = useAsync(() => api.meta(), []);
  const sites = meta.data?.sites || [];
  const list = useAsync(() => api.boq(siteId!, { removed: showRemoved }), [siteId, showRemoved], Boolean(siteId));
  React.useEffect(() => setRemovedHere([]), [siteId]);
  const data = list.data && list.data.site.id === siteId ? list.data : null;
  const manage = Boolean(data?.can.manage);

  const all = data?.items || [];
  const active = all.filter((i) => i.status !== 'removed');
  const removed = [...all.filter((i) => i.status === 'removed'), ...removedHere.filter((r) => !all.some((i) => i.id === r.id))];
  const term = q.trim().toLowerCase();
  const match = (i: BoqItem) => !term || [i.code, i.description, i.work_type || '', i.grade || ''].some((s) => s.toLowerCase().includes(term));
  const rows = active.filter(match);
  const total = active.reduce((a, i) => a + (i.amount || 0), 0);
  const noRate = active.filter((i) => i.rate === null).length;

  const remove = (i: BoqItem) => setConfirm({
    title: `Remove item ${i.code}?`, cta: 'Remove', danger: true,
    body: 'It leaves the BOQ and its estimates stop counting. You can bring it back from the removed list.',
    run: async () => {
      try {
        const out = await api.setBoqStatus(i.id, 'removed');
        setRemovedHere((r) => [...r.filter((x) => x.id !== i.id), { ...i, ...out, status: 'removed' }]);
        showSuccess(`Item ${i.code} removed`);
        void list.refetch();
      } catch (e) { const f = fieldErrorsOf(e); showError(f.fields.status || f.general || Object.values(f.fields)[0] || messageOf(e)); }
    },
  });
  const bringBack = async (i: BoqItem) => {
    try {
      await api.setBoqStatus(i.id, 'active');
      setRemovedHere((r) => r.filter((x) => x.id !== i.id));
      showSuccess(`Item ${i.code} is back`);
      void list.refetch();
    } catch (e) { const f = fieldErrorsOf(e); showError(f.fields.status || f.general || Object.values(f.fields)[0] || messageOf(e)); }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="BOQ" count={data ? active.length : undefined} subtitle="Bill of quantities: every item of work at the site, its unit and rate"
        actions={data && (
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search item" />
            <Btn variant="secondary" icon={Download} disabled={!active.length} onClick={() => void exportBoq(active, data.site.name).catch((e) => showError(messageOf(e)))}>Export to Excel</Btn>
            {manage && <Btn variant="secondary" icon={Upload} onClick={() => setImporting(true)}>Import from Excel</Btn>}
            {manage && <Btn icon={Plus} onClick={() => setEditing('new')} className="h-10 px-4">Add item</Btn>}
          </>
        )}>
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        <SitePicker sites={sites} value={siteId} loading={meta.loading} onChange={(v) => setUrl({ site: v })} />
        {data && active.length > 0 && (
          <div className="flex flex-wrap items-end gap-x-6 gap-y-1">
            <div>
              <p className="text-[11px] font-semibold text-fg-muted">Total amount</p>
              <p className="text-2xl font-extrabold leading-tight tabular-nums text-fg">{inr(total)}</p>
            </div>
            {noRate > 0 && <p className="pb-1 text-xs text-fg-muted">{noRate} item{noRate > 1 ? 's' : ''} without a rate not counted</p>}
          </div>
        )}
      </PageHead>

      {!siteId && !meta.loading && sites.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site to see its BOQ.</p>}
      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}

      {siteId && (
        <Panel>
          {list.loading && !data ? <div className="p-2"><TableSkeleton rows={8} columns={7} /></div>
            : !active.length ? (
              <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="No BOQ items yet"
                description={manage ? 'Add items one by one, or import the whole BOQ from Excel.' : 'Nobody has added BOQ items for this site yet.'}
                action={manage ? { label: 'Import from Excel', onClick: () => setImporting(true) } : undefined} />
            ) : !rows.length ? (
              <EmptyState compact title="Nothing matches" description="Try another word." action={{ label: 'Clear search', onClick: () => setQ(''), variant: 'link' }} />
            ) : (
              <div className={cx('min-h-0 flex-1 overflow-hidden', list.loading && 'opacity-70')}>
                <Table minWidth={980} head={[
                  { label: 'Item no', className: 'w-24' }, { label: 'Description' }, { label: 'Unit', className: 'w-16' },
                  { label: 'Rate', className: 'w-32 text-right' }, { label: 'Estimate qty', className: 'w-32 text-right' },
                  { label: 'Amount', className: 'w-36 text-right' }, { label: 'Done quantity', className: 'w-48' }, ...(manage ? [{ label: '', className: 'w-20' }] : []),
                ]}>
                  {rows.map((i) => (
                    <tr key={i.id} className="transition-colors hover:bg-bg-subtle/50">
                      <td className={cx(td, 'whitespace-nowrap font-semibold')}>{i.code}</td>
                      <td className={td}>
                        <span className="line-clamp-2 max-w-[28rem]">{i.description}</span>
                        {i.work_type && <span className="block text-[11px] text-fg-muted">{i.work_type}</span>}
                      </td>
                      <td className={td}>{i.unit}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{i.rate === null ? <span className="text-fg-muted">No rate</span> : inr(i.rate)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{qtyText(i.estimate)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{inr(i.amount)}</td>
                      <td className={td}><Tag strong={i.source === 'pour'}>{sourceText(i.source, i.grade)}</Tag></td>
                      {manage && (
                        <td className={cx(td, 'whitespace-nowrap text-right')}>
                          <IconBtn label={`Edit ${i.code}`} onClick={() => setEditing(i)}><Pencil className="h-4 w-4" /></IconBtn>
                          <IconBtn label={`Remove ${i.code}`} onClick={() => remove(i)}><Trash2 className="h-4 w-4" /></IconBtn>
                        </td>
                      )}
                    </tr>
                  ))}
                </Table>
              </div>
            )}
        </Panel>
      )}

      {data && manage && (
        <section className="rounded-xl border border-line bg-surface p-3">
          <button type="button" aria-expanded={showRemoved} onClick={() => setShowRemoved(!showRemoved)} className="min-h-9 text-xs font-semibold text-fg underline-offset-2 hover:underline">
            {showRemoved ? 'Hide removed items' : 'Show removed items'}{removed.length ? ` (${removed.length})` : ''}
          </button>
          {showRemoved && (
            removed.length ? (
              <ul className="mt-2 divide-y divide-line/60">
                {removed.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 text-xs text-fg-muted"><span className="font-semibold text-fg line-through">{i.code}</span> · {i.description}</span>
                    <Btn variant="secondary" size="sm" icon={RotateCcw} onClick={() => void bringBack(i)}>Bring back</Btn>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-1 text-xs text-fg-muted">No removed items.</p>
          )}
        </section>
      )}

      {siteId && (
        <>
          <BoqItemDrawer open={Boolean(editing)} siteId={siteId} item={editing === 'new' ? null : editing} meta={meta.data}
            onClose={() => setEditing(null)} onDone={() => { setEditing(null); void list.refetch(); }} />
          <BoqImportDrawer open={importing} siteId={siteId} knownCodes={all.map((i) => i.code)}
            onClose={() => setImporting(false)} onDone={() => { setImporting(false); void list.refetch(); }} />
        </>
      )}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
