'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, Lock, Pencil, RotateCcw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, btnClass, PageHead, Stat } from '@/features/performance/components/ui';
import { useLocationNames } from '@/features/quality-safety/hooks/useLocationNames';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/commercial.api';
import type { ContractDetail, ContractStatus } from '../../api/commercial.api';
import { DIRECTION_LABEL, inr, MODE_HINT, MODE_LABEL, pctText, qtyText, sourceText } from '../../constants/commercial.constants';
import { LedgerSection } from '../billing/LedgerSection';
import { Box, Fact } from '../pours/parts';
import { ContractStatusPill, Tag } from './parts';

const mini = 'border-b border-line/60 px-2 py-2 text-left align-top text-xs sm:text-[13px]';
const miniHead = 'border-b border-line px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-fg-muted';

function Worth({ c }: { c: ContractDetail }) {
  const w = c.worth;
  return (
    <Box title="Worth of work done so far" right={<span className="text-[11px] text-fg-muted">before measurement and bills</span>}>
      <div className="grid gap-2 sm:grid-cols-2">
        <Stat label="Worth so far" value={inr(w.total)} note={w.contract_value ? `${pctText((w.total / w.contract_value) * 100)} of the contract value` : undefined} />
        {w.contract_value !== null && <Stat label="Contract value" value={inr(w.contract_value)} note="Value of one slab × levels" />}
      </div>
      {w.stages.length > 0 && (
        <table className="mt-3 w-full border-separate border-spacing-0">
          <thead><tr><th className={miniHead}>Stage</th><th className={cx(miniHead, 'text-right')}>Share</th><th className={cx(miniHead, 'text-right')}>Levels done</th><th className={cx(miniHead, 'text-right')}>Amount</th></tr></thead>
          <tbody>
            {w.stages.map((s) => (
              <tr key={s.stage_id}>
                <td className={mini}>{s.name}</td>
                <td className={cx(mini, 'text-right tabular-nums')}>{pctText(s.pct)}</td>
                <td className={cx(mini, 'text-right tabular-nums')}>{qtyText(s.levels_done)}</td>
                <td className={cx(mini, 'text-right font-semibold tabular-nums')}>{inr(s.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {w.items.length > 0 && (
        <table className="mt-3 w-full border-separate border-spacing-0">
          <thead><tr><th className={miniHead}>Item</th><th className={cx(miniHead, 'text-right')}>Quantity × rate</th><th className={cx(miniHead, 'text-right')}>Amount</th></tr></thead>
          <tbody>
            {w.items.map((i) => {
              const unit = c.items.find((x) => x.boq_item_id === i.boq_item_id)?.unit || '';
              return (
                <tr key={i.boq_item_id}>
                  <td className={cx(mini, 'font-semibold')}>{i.code}</td>
                  <td className={cx(mini, 'text-right tabular-nums')}>
                    {i.quantity === null ? <span className="text-fg-muted">After measurement</span>
                      : <span className={cx(i.over_cap && 'font-semibold text-[var(--tt-danger)]')}>{qtyText(i.quantity)} {unit} × {inr(i.rate)}</span>}
                    {i.over_cap && <span className="block text-[11px] text-[var(--tt-danger)]">Over the quantity cap</span>}
                  </td>
                  <td className={cx(mini, 'text-right font-semibold tabular-nums')}>{i.amount === null ? <span className="font-normal text-fg-muted">—</span> : inr(i.amount)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {!w.stages.length && !w.items.length && <p className="mt-2 text-xs text-fg-muted">Add items or stages to see what the work is worth.</p>}
    </Box>
  );
}

/** One contract: who, how it is paid, what the work done is worth, items with their rate history, stages and terms. */
export function ContractPage({ id }: { id: number }) {
  const base = useQsBase();
  const res = useAsync(() => api.contract(id), [id]);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const c = res.data;
  const names = useLocationNames(c ? [c.site.id] : []);

  const move = (status: ContractStatus, words: { title: string; body: string; cta: string; ok: string; danger?: boolean }) => setConfirm({
    title: words.title, body: words.body, cta: words.cta, danger: words.danger,
    run: async () => {
      try { res.setData(await api.setContractStatus(id, status)); showSuccess(words.ok); } catch (e) {
        const f = fieldErrorsOf(e); showError(f.fields.status || f.general || Object.values(f.fields)[0] || messageOf(e));
      }
    },
  });

  if (res.error) return <p className="text-sm text-[var(--tt-danger)]">{res.error}</p>;
  if (!c) return <div className="h-96 animate-pulse rounded-xl bg-bg-subtle" />;

  const where = !c.location_ids?.length ? 'Every tower and area' : c.location_ids.map((l) => names[c.site.id]?.[l] || l).join(', ');
  const levelValues = Object.entries(c.level_values || {});

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead
        title={<><Link href={`${base}/contracts`} aria-label="Back to contracts" className="rounded-lg p-1 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>{c.number}<ContractStatusPill status={c.status} /></>}
        subtitle={`${c.title} · ${c.party.name} · ${c.site.name}`}
        actions={(
          <>
            {c.can.manage && c.status !== 'closed' && <Link href={`${base}/contracts/${c.id}/edit`} className={btnClass('secondary')}><Pencil className="h-3.5 w-3.5" />Edit</Link>}
            {c.can.activate && <Btn icon={Check} className="h-10 px-4" onClick={() => move('active', { title: 'Make this contract active?', body: 'Its work starts counting for billing. Items or stages must be set.', cta: 'Make active', ok: 'Contract is active' })}>Make active</Btn>}
            {c.can.close && <Btn variant="secondary" icon={Lock} onClick={() => move('closed', { title: 'Close this contract?', body: 'It can no longer be changed. You can open it again later.', cta: 'Close', ok: 'Contract closed', danger: true })}>Close</Btn>}
            {c.can.reopen && <Btn variant="secondary" icon={RotateCcw} onClick={() => move('active', { title: 'Open this contract again?', body: 'It becomes active and can be changed again.', cta: 'Open again', ok: 'Contract is open again' })}>Open again</Btn>}
          </>
        )}>
        <div className="flex flex-wrap gap-1.5">
          <Tag strong>{DIRECTION_LABEL[c.direction]}</Tag>
          <Tag>{MODE_LABEL[c.billing_mode]}: {MODE_HINT[c.billing_mode].toLowerCase()}</Tag>
          {c.work_types.map((w) => <Tag key={w}>{w}</Tag>)}
        </div>
      </PageHead>

      <Worth c={c} />

      {c.status !== 'draft' && <LedgerSection contractId={c.id} />}

      {c.billing_mode !== 'stage' && (
        <Box title={`Items · ${c.items.length}`}>
          {!c.items.length ? <p className="text-xs text-fg-muted">No items yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0">
                <thead><tr><th className={miniHead}>Item</th><th className={miniHead}>Rate today</th><th className={miniHead}>Rate history</th><th className={cx(miniHead, 'text-right')}>Quantity cap</th></tr></thead>
                <tbody>
                  {c.items.map((i) => (
                    <tr key={i.id}>
                      <td className={mini}>
                        <span className="block font-semibold">{i.code} <span className="font-normal text-fg-muted">· {i.unit}</span></span>
                        <span className="block max-w-[22rem] truncate text-[11px] text-fg-muted" title={i.description}>{i.description}</span>
                        <span className="mt-0.5 block text-[11px] text-fg-muted">{sourceText(i.source, i.grade)}</span>
                      </td>
                      <td className={cx(mini, 'whitespace-nowrap font-semibold tabular-nums')}>{inr(i.rate_today)}</td>
                      <td className={mini}>
                        <ul className="space-y-0.5">
                          {i.rates.map((r, n) => (
                            <li key={r.from_date} className={cx('whitespace-nowrap tabular-nums', n > 0 && 'text-fg-muted')}>{inr(r.rate)} <span className="text-[11px]">from {shortDate(r.from_date)}</span></li>
                          ))}
                        </ul>
                      </td>
                      <td className={cx(mini, 'text-right tabular-nums')}>{i.quantity_cap === null ? <span className="text-fg-muted">No cap</span> : `${qtyText(i.quantity_cap)} ${i.unit}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Box>
      )}

      {c.billing_mode !== 'item' && (
        <Box title="Stages" right={<span className="text-[11px] text-fg-muted">Value of one slab: <span className="font-semibold text-fg">{inr(c.level_value)}</span></span>}>
          {levelValues.length > 0 && (
            <p className="mb-2 text-xs text-fg-muted">Different value at {levelValues.map(([l, v]) => `${names[c.site.id]?.[l] || l}: ${inr(v)}`).join(' · ')}</p>
          )}
          {!c.stages.length ? <p className="text-xs text-fg-muted">No stages yet.</p> : (
            <table className="w-full border-separate border-spacing-0">
              <thead><tr><th className={miniHead}>Stage</th><th className={miniHead}>Workflow</th><th className={cx(miniHead, 'text-right')}>Share</th><th className={cx(miniHead, 'text-right')}>Of one slab</th></tr></thead>
              <tbody>
                {c.stages.map((s) => (
                  <tr key={s.stage_id}>
                    <td className={cx(mini, 'font-semibold')}>{s.name}</td>
                    <td className={cx(mini, 'text-fg-muted')}>{s.workflow.name}</td>
                    <td className={cx(mini, 'text-right tabular-nums')}>{pctText(s.pct)}</td>
                    <td className={cx(mini, 'text-right tabular-nums')}>{c.level_value ? inr((c.level_value * s.pct) / 100) : '—'}</td>
                  </tr>
                ))}
                <tr>
                  <td className={cx(mini, 'font-semibold')} colSpan={2}>Total</td>
                  <td className={cx(mini, 'text-right font-semibold tabular-nums')}>{pctText(c.stages.reduce((a, s) => a + s.pct, 0))}</td>
                  <td className={mini} />
                </tr>
              </tbody>
            </table>
          )}
        </Box>
      )}

      <Box title="Terms">
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label="Retention">{pctText(c.retention_pct)}{c.retention_terms ? ` · ${c.retention_terms}` : ''}</Fact>
          <Fact label="Advance">{c.advance_amount ? `${inr(c.advance_amount)} · recovered ${pctText(c.advance_recovery_pct)} of each bill` : 'None'}</Fact>
          <Fact label="GST">{pctText(c.gst_pct)}</Fact>
          <Fact label="TDS">{pctText(c.tds_pct)}</Fact>
          <Fact label="Dates">{c.start_date ? shortDate(c.start_date) : 'No start date'} – {c.end_date ? shortDate(c.end_date) : 'open'}</Fact>
          <Fact label="Where">{where}</Fact>
          {c.note && <Fact label="Note">{c.note}</Fact>}
        </dl>
      </Box>

      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
