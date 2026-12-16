'use client';

import React from 'react';
import Link from 'next/link';
import { Ban, FileSpreadsheet, IndianRupee, RotateCw, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { orgToday } from '@/lib/datetime';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead, Panel, Table, td } from '@/features/performance/components/ui';
import { inputCls } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/materials.api';
import type { ReconRow, Reconciliation, Recovery, RecoveryFilter } from '../../api/materials.api';
import { inr, pctText, qtyText } from '../../constants/commercial.constants';
import { ReasonDialog, red, sitesInReach } from '../billing/parts';
import { SitePicker, useUrlState } from '../commercial/parts';
import { Box } from '../pours/parts';
import { PickOne } from '../ui';
import { exportReconciliation } from './reconExcel';
import { RecoverDrawer } from './RecoverDrawer';

type View = 'recon' | 'recoveries';

/** Quantity with its unit. */
const q3 = (v: number, unit: string) => `${qtyText(v)} ${unit}`;

/** Used more than allowed is red; less used than the norm and no norm are plain notes. */
function RowNote({ r }: { r: ReconRow }) {
  if (r.no_norm) return <span className="block text-[11px] text-fg-muted">No norm</span>;
  if (r.short) return <span className="block text-[11px] text-fg-muted">Less used than norm</span>;
  return null;
}

/** Theoretical vs actual per contractor and material, with charge / do not charge; RMC received vs poured. */
function ReconView({ siteId, siteName, to, partyId, onCharged, onContractors }: {
  siteId: number; siteName: string; to: string; partyId: number | null; onCharged: () => void; onContractors: (list: { id: number; name: string }[]) => void;
}) {
  const load = useAsync(async () => ({ key: `${siteId}|${to}|${partyId}`, data: await api.reconciliation({ site_id: siteId, to: to || null, party_id: partyId }) }), [siteId, to, partyId]);
  const d: Reconciliation | null = load.data?.key === `${siteId}|${to}|${partyId}` ? load.data.data : null;
  const [act, setAct] = React.useState<{ mode: 'charge' | 'waive'; row: ReconRow } | null>(null);
  const [saving, setSaving] = React.useState(false);
  const canRecover = Boolean(d?.can.recover);
  React.useEffect(() => { if (d) onContractors(d.contractors || []); }, [d, onContractors]);

  const download = async () => {
    if (!d) return;
    setSaving(true);
    try { await exportReconciliation(d, siteName); } catch (e) { showError(messageOf(e)); } finally { setSaving(false); }
  };

  if (load.error) return <p className="text-sm text-[var(--tt-danger)]">{load.error}</p>;
  if (!d) return <Panel><div className="p-2"><TableSkeleton rows={8} columns={10} /></div></Panel>;
  const total = d.items.reduce((a, r) => a + r.amount, 0);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fg-muted">Up to {shortDate(d.to)} · actual = given − taken back · allowed = norm + wastage{total > 0 ? <> · to recover <span className={cx('font-semibold', red)}>{inr(total)}</span></> : null}</p>
        <div className="flex gap-2">
          <Btn variant="secondary" size="sm" icon={RotateCw} loading={load.loading} onClick={() => void load.refetch()}>Refresh</Btn>
          {d.items.length > 0 && <Btn variant="secondary" size="sm" icon={FileSpreadsheet} loading={saving} onClick={() => void download()}>Excel</Btn>}
        </div>
      </div>
      <Panel className="flex-none">
        {!d.items.length ? (
          <EmptyState compact title="Nothing to check yet" description="Give material to contractors, and set norms for the work, to see it here." />
        ) : (
          <div className={cx(load.loading && 'opacity-70')}>
            <Table minWidth={1320} head={[
              { label: 'Contractor' }, { label: 'Material' }, { label: 'Theoretical', className: 'text-right' }, { label: 'Allowed', className: 'text-right' },
              { label: 'Actual', className: 'text-right' }, { label: 'Variance', className: 'w-24 text-right' }, { label: 'Excess', className: 'text-right' },
              { label: 'Already settled', className: 'text-right' }, { label: 'To recover', className: 'text-right' }, { label: 'Amount', className: 'text-right' },
              ...(canRecover ? [{ label: '', className: 'w-56' }] : []),
            ]}>
              {d.items.map((r) => {
                const over = r.excess > 0;
                return (
                  <tr key={`${r.party?.id ?? 0}-${r.material.id}`}>
                    <td className={td}><span className="block max-w-[12rem] truncate font-semibold">{r.party?.name || 'Own team'}</span></td>
                    <td className={td}>
                      <span className="block max-w-[12rem] truncate">{r.material.name}</span>
                      <span className="block text-[11px] text-fg-muted">Wastage {pctText(r.wastage_pct)}</span>
                    </td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{q3(r.theoretical, r.unit)}</td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{q3(r.allowed, r.unit)}</td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>
                      <span className="font-semibold">{q3(r.actual, r.unit)}</span>
                      {r.returned > 0 && <span className="block text-[11px] text-fg-muted">{qtyText(r.issued)} − {qtyText(r.returned)}</span>}
                      <RowNote r={r} />
                    </td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums', over && red)}>{r.variance_pct === null ? '—' : `${r.variance_pct > 0 ? '+' : ''}${pctText(r.variance_pct)}`}</td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums', over && cx('font-semibold', red))}>{over ? q3(r.excess, r.unit) : '—'}</td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums text-fg-muted')}>{r.settled ? q3(r.settled, r.unit) : '—'}</td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums', r.to_recover > 0 && cx('font-semibold', red))}>{r.to_recover > 0 ? q3(r.to_recover, r.unit) : '—'}</td>
                    <td className={cx(td, 'whitespace-nowrap text-right tabular-nums', r.amount > 0 && 'font-semibold')}>
                      {r.amount > 0 ? inr(r.amount) : '—'}
                      {r.to_recover > 0 && !r.rate && <span className="block text-[11px] font-normal text-fg-muted">No rate set</span>}
                    </td>
                    {canRecover && (
                      <td className={td}>
                        {r.party && r.to_recover > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {r.contracts.length > 0 && <Btn size="sm" icon={IndianRupee} onClick={() => setAct({ mode: 'charge', row: r })}>Charge</Btn>}
                            <Btn size="sm" variant="secondary" icon={Ban} onClick={() => setAct({ mode: 'waive', row: r })}>Do not charge</Btn>
                            {!r.contracts.length && <span className="w-full text-[11px] text-fg-muted">No active contract to charge on</span>}
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </Table>
          </div>
        )}
      </Panel>

      {d.rmc.length > 0 && (
        <Box title="RMC received vs poured">
          <div className="-mx-3.5 sm:-mx-4">
            <Table minWidth={640} head={[{ label: 'RMC' }, { label: 'Received', className: 'text-right' }, { label: 'Poured', className: 'text-right' }, { label: 'Difference', className: 'text-right' }]}>
              {d.rmc.map((r) => (
                <tr key={r.material.id}>
                  <td className={td}><span className="font-semibold">{r.material.name}</span>{r.material.grade && <span className="text-fg-muted"> · {r.material.grade}</span>}</td>
                  <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{q3(r.received, r.material.unit)}</td>
                  <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{q3(r.poured, r.material.unit)}</td>
                  <td className={cx(td, 'whitespace-nowrap text-right tabular-nums font-semibold')}>
                    {r.difference > 0 ? '+' : r.difference < 0 ? '−' : ''}{q3(Math.abs(r.difference), r.material.unit)}
                    {r.difference_pct !== null && <span className="block text-[11px] font-normal text-fg-muted">{r.difference_pct > 0 ? '+' : ''}{pctText(r.difference_pct)}</span>}
                  </td>
                </tr>
              ))}
            </Table>
          </div>
          <p className="mt-2 text-[11px] text-fg-muted">Received: RMC material in at the store. Poured: pours with an RMC supplier.</p>
        </Box>
      )}

      {act && (
        <RecoverDrawer open mode={act.mode} row={act.row} siteId={siteId} to={d.to} onClose={() => setAct(null)}
          onDone={() => { setAct(null); void load.refetch(); onCharged(); }} />
      )}
    </>
  );
}

const STATUS_OPTIONS: { value: RecoveryFilter | 'all'; label: string }[] = [
  { value: 'all', label: 'All' }, { value: 'open', label: 'Open' }, { value: 'billed', label: 'In a bill' }, { value: 'waived', label: 'Not charged' },
];

/** Charges and waivers at the site: open ones may be waived or removed until a bill takes them. */
function RecoveriesView({ siteId, version }: { siteId: number; version: number }) {
  const base = useQsBase();
  const [status, setStatus] = React.useState<RecoveryFilter | 'all'>('all');
  const list = useAsync(() => api.recoveries({ site_id: siteId, status: status === 'all' ? null : status }), [siteId, status, version]);
  const [waiving, setWaiving] = React.useState<Recovery | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const items = list.data?.items || [];
  const can = Boolean(list.data?.can.recover);

  const remove = (r: Recovery) => setConfirm({
    title: `Remove this charge to ${r.party.name}?`, body: 'Use this when it was charged by mistake. The extra use shows again in reconciliation.', cta: 'Remove', danger: true,
    run: async () => { try { await api.deleteRecovery(r.id); showSuccess('Charge removed'); void list.refetch(); } catch (e) { showError(messageOf(e)); } },
  });

  return (
    <>
      <PickOne<RecoveryFilter | 'all'> label="Status" value={status} options={STATUS_OPTIONS} onChange={setStatus} />
      {list.error && <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>}
      <Panel className="flex-none">
        {list.loading && !list.data ? <div className="p-2"><TableSkeleton rows={6} columns={8} /></div>
          : !items.length ? <EmptyState compact title="No charges" description="Charges made from reconciliation show here until a bill takes them." />
            : (
              <div className={cx(list.loading && 'opacity-70')}>
                <Table minWidth={1100} head={[
                  { label: 'Up to', className: 'w-28' }, { label: 'Contractor' }, { label: 'Contract' }, { label: 'Material' }, { label: 'Quantity', className: 'text-right' },
                  { label: 'Rate', className: 'text-right' }, { label: 'Amount', className: 'text-right' }, { label: 'Status' }, ...(can ? [{ label: '', className: 'w-48' }] : []),
                ]}>
                  {items.map((r) => {
                    const open = r.status === 'open' && !r.bill;
                    return (
                      <tr key={r.id}>
                        <td className={cx(td, 'whitespace-nowrap text-fg-muted')}>{shortDate(r.period_to)}</td>
                        <td className={td}><span className="block max-w-[12rem] truncate font-semibold">{r.party.name}</span></td>
                        <td className={td}>
                          {r.contract ? (
                            <><span className="block max-w-[12rem] truncate">{r.contract.number}</span><span className="block max-w-[12rem] truncate text-[11px] text-fg-muted">{r.contract.title}</span></>
                          ) : '—'}
                        </td>
                        <td className={td}>{r.material.name}</td>
                        <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{q3(r.excess_qty, r.material.unit)}</td>
                        <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{r.status === 'waived' ? '—' : inr(r.rate)}</td>
                        <td className={cx(td, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{r.status === 'waived' ? '—' : inr(r.amount)}</td>
                        <td className={td}>
                          {r.bill ? (
                            <Link href={`${base}/bills/${r.bill.id}`} className="font-semibold underline-offset-2 hover:underline">In bill {r.bill.number}</Link>
                          ) : r.status === 'waived' ? (
                            <><span className="font-semibold">Not charged</span>{r.waive_reason && <span className="block max-w-[14rem] truncate text-[11px] text-fg-muted" title={r.waive_reason}>{r.waive_reason}</span>}</>
                          ) : <span className="font-semibold">Open</span>}
                          {r.note && <span className="block max-w-[14rem] truncate text-[11px] text-fg-muted" title={r.note}>{r.note}</span>}
                        </td>
                        {can && (
                          <td className={td}>
                            {open && (
                              <div className="flex gap-1">
                                <Btn size="sm" variant="ghost" icon={Ban} onClick={() => setWaiving(r)}>Do not charge</Btn>
                                <Btn size="sm" variant="ghost" icon={Trash2} onClick={() => remove(r)}>Remove</Btn>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </Table>
              </div>
            )}
      </Panel>
      {waiving && (
        <ReasonDialog<Recovery>
          words={{ title: `Do not charge ${waiving.party.name}?`, body: 'The extra use is settled without charge.', label: 'Why not charged', cta: 'Do not charge', ok: 'Marked as not charged', need: 'Say why it is not charged' }}
          call={(reason) => api.waiveRecovery(waiving.id, reason)} onClose={() => setWaiving(null)} onDone={() => { setWaiving(null); void list.refetch(); }} />
      )}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

/** Material reconciliation per contractor at a site, and the recoveries charged from it. */
export function ReconciliationPage() {
  const [url, setUrl] = useUrlState(['site', 'to', 'party', 'view']);
  const siteId = Number(url.site) || null;
  const today = orgToday();
  const to = url.to && url.to <= today ? url.to : today;
  const partyId = Number(url.party) || null;
  const view: View = url.view === 'recoveries' ? 'recoveries' : 'recon';
  const [version, setVersion] = React.useState(0);
  const sites = useAsync(() => sitesInReach(), []);
  const list = sites.data || [];
  const siteName = list.find((s) => s.id === siteId)?.name || '';
  // Contractors at the site, for the filter: they come with the reconciliation answer (all of them, whatever the filter).
  const [found, setFound] = React.useState<{ siteId: number | null; list: { id: number; name: string }[] }>({ siteId: null, list: [] });
  const onContractors = React.useCallback((list: { id: number; name: string }[]) => setFound({ siteId, list }), [siteId]);
  const contractors = found.siteId === siteId ? found.list : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-6">
      <PageHead title="Material reconciliation" subtitle="Material given to each contractor against what their work should take"
        actions={siteId ? <SegmentedControl<View> fitText value={view} onChange={(v) => setUrl({ view: v === 'recon' ? null : v })} options={[{ value: 'recon', label: 'Reconciliation' }, { value: 'recoveries', label: 'Charges' }]} /> : undefined}>
        {sites.error && <p className="text-sm text-[var(--tt-danger)]">{sites.error}</p>}
        <SitePicker sites={list} value={siteId} loading={sites.loading} onChange={(v) => setUrl({ site: v, party: null })} />
        {siteId && view === 'recon' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-xs text-fg-muted">Up to
              <input type="date" value={to} max={today} onChange={(e) => setUrl({ to: e.target.value && e.target.value !== today ? e.target.value : null })} aria-label="Up to date" className={cx(inputCls(), 'h-9 w-auto')} />
            </label>
            {contractors.length > 0 && (
              <SearchableFilterDropdown label="Contractor" allLabel="All contractors" value={partyId} options={contractors.map((c) => ({ value: c.id, label: c.name }))} onChange={(v) => setUrl({ party: v })} />
            )}
          </div>
        )}
      </PageHead>

      {!siteId ? (
        !sites.loading && list.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site.</p>
      ) : view === 'recon' ? (
        <ReconView siteId={siteId} siteName={siteName} to={to} partyId={partyId} onCharged={() => setVersion((v) => v + 1)} onContractors={onContractors} />
      ) : (
        <RecoveriesView siteId={siteId} version={version} />
      )}
    </div>
  );
}
