'use client';

import React from 'react';
import { ChevronDown, ChevronRight, RotateCw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, SearchBox, Table, td } from '@/features/performance/components/ui';
import * as api from '../../api/commercial.api';
import { qtyText, signed, sourceText } from '../../constants/commercial.constants';
import { SitePicker, Tag, useUrlState } from './parts';

const WAIT = 'After measurement';

function Actual({ v }: { v: number | null }) {
  return v === null ? <span className="text-[11px] text-fg-muted">{WAIT}</span> : <>{qtyText(v)}</>;
}
/** More than planned is red; less or equal stays ink. */
function Diff({ v, actual }: { v: number | null; actual: number | null }) {
  if (actual === null || v === null) return <span className="text-fg-muted">—</span>;
  return <span className={cx('font-semibold', v > 0 ? 'text-[var(--tt-danger)]' : 'text-fg')}>{signed(v)}</span>;
}

/**
 * Per BOQ item: the planned quantity (Estimates), what is done (concrete from pours today; the rest after measurement)
 * and the difference, opening into one row per tower.
 */
export function EstimateVsActualPage() {
  const [url, setUrl] = useUrlState(['site']);
  const siteId = Number(url.site) || null;
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState<number[]>([]);
  const meta = useAsync(() => api.meta(), []);
  const sites = meta.data?.sites || [];
  const eva = useAsync(() => api.estimateVsActual(siteId!), [siteId], Boolean(siteId));
  const data = eva.data && eva.data.site.id === siteId ? eva.data : null;
  const term = q.trim().toLowerCase();
  const items = (data?.items || []).filter((i) => !term || `${i.code} ${i.description}`.toLowerCase().includes(term));
  const over = (data?.items || []).filter((i) => i.actual !== null && (i.diff ?? 0) > 0).length;
  const toggle = (id: number) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHead title="Estimate vs actual" subtitle="Planned quantity against work done, per BOQ item"
        actions={data && (
          <>
            <SearchBox value={q} onChange={setQ} placeholder="Search item" />
            <Btn variant="secondary" icon={RotateCw} loading={eva.loading} onClick={() => void eva.refetch()}>Refresh</Btn>
          </>
        )}>
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        <SitePicker sites={sites} value={siteId} loading={meta.loading} onChange={(v) => setUrl({ site: v })} />
        {data && over > 0 && <p className="text-xs font-semibold text-[var(--tt-danger)]">{over} item{over > 1 ? 's' : ''} over the estimate</p>}
      </PageHead>

      {!siteId && !meta.loading && sites.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site.</p>}
      {eva.error && <p className="text-sm text-[var(--tt-danger)]">{eva.error}</p>}

      {siteId && (
        <Panel>
          {eva.loading && !data ? <div className="p-2"><TableSkeleton rows={8} columns={6} /></div>
            : !items.length ? (
              <EmptyState compact={Boolean(term)} illustration={term ? undefined : { src: '/vectors/review.svg', width: 200, height: 140, alt: '' }}
                title={term ? 'Nothing matches' : 'No BOQ items yet'} description={term ? 'Try another word.' : 'Add the BOQ and its estimates first.'} />
            ) : (
              <div className={cx('min-h-0 flex-1 overflow-hidden', eva.loading && 'opacity-70')}>
                <Table minWidth={860} head={[
                  { label: 'Item' }, { label: 'Unit', className: 'w-16' }, { label: 'Estimate', className: 'w-32 text-right' },
                  { label: 'Actual', className: 'w-36 text-right' }, { label: 'Difference', className: 'w-32 text-right' }, { label: 'Done quantity', className: 'w-52' },
                ]}>
                  {items.map((i) => {
                    const expanded = open.includes(i.id);
                    return (
                      <React.Fragment key={i.id}>
                        <tr onClick={() => i.towers.length && toggle(i.id)} className={cx('transition-colors', i.towers.length > 0 && 'cursor-pointer hover:bg-bg-subtle/50')}>
                          <td className={td}>
                            <span className="flex items-start gap-1.5">
                              {i.towers.length > 0 ? (expanded ? <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" /> : <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" />) : <span className="w-4" />}
                              <span className="min-w-0">
                                <span className="block font-semibold">{i.code}</span>
                                <span className="line-clamp-2 max-w-[28rem] text-[11px] text-fg-muted">{i.description}</span>
                              </span>
                            </span>
                          </td>
                          <td className={td}>{i.unit}</td>
                          <td className={cx(td, 'text-right tabular-nums')}>{qtyText(i.estimate)}</td>
                          <td className={cx(td, 'text-right tabular-nums')}><Actual v={i.actual} /></td>
                          <td className={cx(td, 'text-right tabular-nums')}><Diff v={i.diff} actual={i.actual} /></td>
                          <td className={td}><Tag strong={i.source === 'pour'}>{sourceText(i.source, i.grade)}</Tag></td>
                        </tr>
                        {expanded && i.towers.map((t) => (
                          <tr key={t.location_id} className="bg-bg-subtle/40">
                            <td className={cx(td, 'pl-12 text-fg-muted')}>{t.name}</td>
                            <td className={td} />
                            <td className={cx(td, 'text-right tabular-nums')}>{qtyText(t.estimate)}</td>
                            <td className={cx(td, 'text-right tabular-nums')}><Actual v={t.actual} /></td>
                            <td className={cx(td, 'text-right tabular-nums')}><Diff v={t.diff} actual={t.actual} /></td>
                            <td className={td} />
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </Table>
              </div>
            )}
        </Panel>
      )}
    </div>
  );
}
