'use client';

import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { orgToday } from '@/lib/datetime';
import { Drawer } from '@/components/ui/Drawer';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, IconBtn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/billing.api';
import type { BillDetail, BillLine, BillTotals } from '../../api/billing.api';
import type { Direction } from '../../api/commercial.api';
import { inr, numOrNull, qtyText } from '../../constants/commercial.constants';
import { NumInput, RupeeInput } from '../commercial/parts';
import { dropErrors, More, otherErrors, PickOne } from '../ui';
import { mini, miniHead, red, useStep } from './parts';
import { TotalsTable } from './TotalsTable';

interface AdjRow { way: 'add' | 'less'; label: string; amount: string }

const skeleton = <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />;
const FIELDS = ['contract_id', 'period_to', 'bill_date', 'their_number', 'adjustments', 'items', 'note', 'claimed'];

function useDebounced<T>(value: T, ms = 400) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** The abstract while making a bill; payable lines take the contractor's claimed quantity (over-claim in red). */
function LinesTable({ lines, payable, claimed, onClaim }: { lines: BillLine[]; payable: boolean; claimed: Record<string, string>; onClaim: (key: string, v: string) => void }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] border-separate border-spacing-0">
        <thead>
          <tr>
            <th className={miniHead}>Item</th>
            <th className={cx(miniHead, 'text-right')}>Previous</th>
            <th className={cx(miniHead, 'text-right')}>This bill</th>
            <th className={cx(miniHead, 'text-right')}>Up to date</th>
            {payable && <th className={cx(miniHead, 'w-32 text-right')}>Claimed</th>}
            <th className={cx(miniHead, 'text-right')}>Rate</th>
            <th className={cx(miniHead, 'text-right')}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => {
            const c = numOrNull(claimed[l.key] ?? '');
            const over = c !== null && c > l.this_qty + 1e-9;
            return (
              <tr key={l.key}>
                <td className={mini}>
                  <span className="block font-semibold">{l.code ? `${l.code} · ` : ''}<span className="font-normal">{l.description}</span></span>
                  <span className="text-[11px] text-fg-muted">{l.unit}</span>
                  {l.over_cap && <span className={cx('block text-[11px] font-semibold', red)}>Over the quantity cap</span>}
                </td>
                <td className={cx(mini, 'text-right tabular-nums text-fg-muted')}>{qtyText(l.previous_qty)}</td>
                <td className={cx(mini, 'text-right font-semibold tabular-nums')}>{qtyText(l.this_qty)}</td>
                <td className={cx(mini, 'text-right tabular-nums', l.over_cap && cx('font-semibold', red))}>{qtyText(l.cumulative_qty)}</td>
                {payable && (
                  <td className={cx(mini, 'text-right')}>
                    <NumInput label={`Claimed for ${l.code || l.description}`} value={claimed[l.key] ?? ''} error={over ? 'over' : undefined} placeholder={qtyText(l.this_qty)} onChange={(v) => onClaim(l.key, v)} />
                    {over && <span className={cx('mt-0.5 block text-[11px] font-semibold', red)}>More than certified</span>}
                  </td>
                )}
                <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{inr(l.rate)}</td>
                <td className={cx(mini, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{inr(l.amount)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Make a bill (or change a draft): the contract, the work end date and bill date (their bill number when a contractor
 * bills us), a live preview of the abstract, adjustments (minus = deduction) and claimed quantities. Saves a draft.
 */
export function BillFormDrawer({ open, bill, defaultSiteId, defaultContractId, onClose, onDone }: {
  open: boolean; bill?: BillDetail | null; defaultSiteId?: number | null; defaultContractId?: number | null; onClose: () => void; onDone: (b: BillDetail) => void;
}) {
  const editing = Boolean(bill);
  const s = useStep<BillDetail>(onDone, editing ? 'Draft saved' : 'Bill saved as draft');
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [contractId, setContractId] = React.useState<number | null>(null);
  const [periodTo, setPeriodTo] = React.useState('');
  const [billDate, setBillDate] = React.useState('');
  const [their, setTheir] = React.useState('');
  const [adj, setAdj] = React.useState<AdjRow[]>([]);
  const [claimed, setClaimed] = React.useState<Record<string, string>>({});
  const [note, setNote] = React.useState('');
  const { reset, setErrors } = s;

  React.useEffect(() => {
    if (!open) return;
    reset();
    if (bill) {
      setSiteId(bill.site.id); setContractId(bill.contract.id); setPeriodTo(bill.period_to); setBillDate(bill.bill_date); setTheir(bill.their_number || '');
      setAdj(bill.adjustments.map((a) => ({ way: a.amount < 0 ? 'less' : 'add', label: a.label, amount: String(Math.abs(a.amount)) })));
      setClaimed(Object.fromEntries(bill.lines.filter((l) => l.claimed_qty !== null && l.claimed_qty !== undefined).map((l) => [l.key, String(l.claimed_qty)])));
      setNote(bill.note || '');
    } else {
      setSiteId(defaultSiteId ?? null); setContractId(defaultContractId ?? null); setPeriodTo(orgToday()); setBillDate(orgToday()); setTheir(''); setAdj([]); setClaimed({}); setNote('');
    }
  }, [open, bill, defaultSiteId, defaultContractId, reset]);

  const form = useAsync(() => api.billForm(), [], open && !editing);
  const siteList = form.data?.sites || [];
  React.useEffect(() => { if (open && !editing && !siteId && siteList.length === 1) setSiteId(siteList[0].id); }, [open, editing, siteId, siteList]);
  // Active contracts of the site only: a closed contract takes no new bill.
  const options = siteId ? (form.data?.contracts || []).filter((c) => c.site_id === siteId && c.status === 'active') : [];
  React.useEffect(() => { if (open && !editing && form.data && siteId && !contractId && options.length === 1) setContractId(options[0].id); }, [open, editing, form.data, siteId, contractId, options]);

  const period = useDebounced(periodTo);
  // A draft's own work is already in it, so the preview (unbilled work only) is for new bills.
  const preview = useAsync(() => api.billPreview(contractId!, period || null), [contractId, period], open && !editing && Boolean(contractId));
  const p = !editing && contractId && preview.data?.contract.id === contractId ? preview.data : null;
  const direction: Direction | null = bill?.direction || p?.contract.direction || options.find((c) => c.id === contractId)?.direction || null;
  const payable = direction === 'payable';
  const lines: BillLine[] = editing ? bill!.lines : p?.lines || [];
  const base: BillTotals | null = editing ? bill!.totals : p?.totals || null;
  const adjTotal = adj.reduce((a, r) => a + (numOrNull(r.amount) || 0) * (r.way === 'less' ? -1 : 1), 0);
  const totals = base ? { ...base, adjustments: Math.round(adjTotal * 100) / 100, net: Math.round((base.net - base.adjustments + adjTotal) * 100) / 100 } : null;
  const noRate = p ? Object.values(p.errors || {}) : [];
  const periodMoved = editing && periodTo !== bill!.period_to;

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const setRow = (i: number, patch: Partial<AdjRow>) => { setAdj((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r))); clear(`adjustments.${i}`); };
  const e = s.errors;

  const save = () => {
    const local: Record<string, string> = {};
    if (!contractId) local.contract_id = 'Pick the contract';
    if (!periodTo) local.period_to = 'Pick the date';
    if (!billDate) local.bill_date = 'Pick the date';
    if (payable && !their.trim()) local.their_number = 'Their bill number';
    adj.forEach((r, i) => {
      if (!r.label.trim()) local[`adjustments.${i}.label`] = 'Say what it is for, like NCR-12 repair cost';
      const a = numOrNull(r.amount);
      if (a === null || !(a > 0)) local[`adjustments.${i}.amount`] = 'Amount';
    });
    if (!editing && p && !p.lines.length) local.period_to = 'No certified work to bill up to this date';
    const claimedOut: Record<string, number> = {};
    if (payable) for (const l of lines) { const c = numOrNull(claimed[l.key] ?? ''); if (c !== null && Number.isFinite(c)) claimedOut[l.key] = c; }
    const body = {
      contract_id: contractId!, period_to: periodTo || null, bill_date: billDate || null, their_number: payable ? their.trim() || null : null,
      adjustments: adj.map((r) => ({ label: r.label.trim(), amount: (numOrNull(r.amount) || 0) * (r.way === 'less' ? -1 : 1) })),
      ...(payable ? { claimed: claimedOut } : {}), note: note.trim() || null,
    };
    void s.run(local, () => (editing ? api.updateBill(bill!.id, body) : api.createBill(body)));
  };

  const shown = (k: string) => FIELDS.some((f) => k === f || k.startsWith(`${f}.`));
  const rest = s.general || otherErrors(e, shown);

  return (
    <Drawer open={open} onClose={onClose} title={editing ? `Edit ${bill!.number}` : 'New bill'} maxWidthClassName="sm:max-w-3xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn onClick={save} loading={s.busy} className="h-10 px-4">Save draft</Btn>
        </div>
      )}>
      <div className="flex flex-col gap-5">
        {editing ? (
          <p className="text-sm text-fg"><span className="font-semibold">{bill!.contract.number}</span> · {bill!.contract.title} · {bill!.party.name}</p>
        ) : (
          <>
            {siteList.length !== 1 && (
              <Field label="Site" required error={e.site_id}>
                {form.loading && !form.data ? skeleton
                  : form.error ? <p className={cx('text-xs', red)}>{form.error}</p>
                  : siteList.length ? <PickOne<number> label="Site" value={siteId} many={8} placeholder="Pick the site" options={siteList.map((x) => ({ value: x.id, label: x.name }))}
                    onChange={(v) => { setSiteId(v); setContractId(null); setClaimed({}); clear('contract_id'); }} />
                    : <p className="text-xs text-fg-muted">No sites assigned to you.</p>}
              </Field>
            )}
            {siteId && (
              <Field label="Contract" required error={e.contract_id}>
                {form.loading && !form.data ? skeleton
                  : options.length ? <PickOne<number> label="Contract" value={contractId} error={e.contract_id} many={8} placeholder="Pick the contract"
                    options={options.map((c) => ({ value: c.id, label: `${c.number} · ${c.party.name}`, hint: c.title }))} onChange={(v) => { setContractId(v); setClaimed({}); clear('contract_id', 'items', 'period_to'); }} />
                    : <p className="text-xs text-fg-muted">No active contract at this site.</p>}
              </Field>
            )}
          </>
        )}

        {contractId && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Work up to" required error={e.period_to} hint={periodMoved ? 'The lines are made again from certified work up to this date when you save.' : 'Certified work with dates up to this day.'}>
                <input type="date" value={periodTo} max={orgToday()} onChange={(x) => { setPeriodTo(x.target.value); clear('period_to', 'items'); }} aria-label="Work up to" className={inputCls(e.period_to)} />
              </Field>
              <Field label="Bill date" required error={e.bill_date}>
                <input type="date" value={billDate} onChange={(x) => { setBillDate(x.target.value); clear('bill_date'); }} aria-label="Bill date" className={inputCls(e.bill_date)} />
              </Field>
            </div>
            {payable && (
              <Field label="Their bill number" required error={e.their_number}>
                <input value={their} maxLength={60} onChange={(x) => { setTheir(x.target.value); clear('their_number'); }} aria-label="Their bill number" placeholder="INV-7" className={`${inputCls(e.their_number)} sm:max-w-xs`} />
              </Field>
            )}

            <Field label={payable ? 'Work in this bill · enter what they claimed' : 'Work in this bill'} error={e.items || e.claimed}>
              {!editing && preview.loading && !p ? <div className="h-32 animate-pulse rounded-lg bg-bg-subtle" />
                : !editing && preview.error ? <p className={cx('text-xs', red)}>{preview.error}</p>
                  : !lines.length ? <p className="text-xs text-fg-muted">No certified work to bill up to this date.</p>
                    : (
                      <div className="space-y-1">
                        {p && <p className="text-[11px] text-fg-muted">{p.measurements} measurement{p.measurements === 1 ? '' : 's'}</p>}
                        <LinesTable lines={lines} payable={payable} claimed={claimed} onClaim={(k, v) => { setClaimed((c) => ({ ...c, [k]: v })); clear('claimed', 'items'); }} />
                      </div>
                    )}
              {noRate.length > 0 && <ul className={cx('mt-1 space-y-0.5 text-xs font-semibold', red)}>{noRate.map((t) => <li key={t}>{t}</li>)}</ul>}
            </Field>

            <Field label="Additions and deductions" hint="For example NCR repair cost or material given to them.">
              <div className="space-y-2">
                {adj.map((r, i) => {
                  const le = e[`adjustments.${i}.label`];
                  const ae = e[`adjustments.${i}.amount`];
                  return (
                    <div key={i} className="rounded-lg border border-line p-2.5">
                      <div className="flex flex-wrap items-start gap-2">
                        <PickOne<'add' | 'less'> label="Add or deduct" value={r.way} options={[{ value: 'less', label: 'Deduct' }, { value: 'add', label: 'Add' }]} onChange={(v) => setRow(i, { way: v })} />
                        <div className="min-w-[12rem] flex-1">
                          <input value={r.label} maxLength={120} onChange={(x) => setRow(i, { label: x.target.value })} aria-label="What it is for" placeholder="What it is for" className={inputCls(le)} />
                          {le && <p className={cx('mt-1 text-xs', red)}>{le}</p>}
                        </div>
                        <div className="w-40">
                          <RupeeInput label="Amount" value={r.amount} error={ae} onChange={(v) => setRow(i, { amount: v })} />
                          {ae && <p className={cx('mt-1 text-xs', red)}>{ae}</p>}
                        </div>
                        <IconBtn label="Remove" onClick={() => { setAdj((rows) => rows.filter((_, j) => j !== i)); setErrors((x) => dropErrors(x, 'adjustments')); }}><Trash2 className="h-4 w-4" /></IconBtn>
                      </div>
                    </div>
                  );
                })}
                {adj.length < 20 && <Btn variant="secondary" size="sm" icon={Plus} onClick={() => setAdj((rows) => [...rows, { way: 'less', label: '', amount: '' }])}>Add a line</Btn>}
              </div>
            </Field>

            {p && (p.recoveries?.length ?? 0) > 0 && (
              <Field label="Material recovery" hint="Extra material they used, charged from material reconciliation.">
                <ul className="space-y-1">
                  {p.recoveries!.map((r) => (
                    <li key={r.id} className="flex items-center justify-between gap-3 text-xs sm:text-[13px]">
                      <span className="min-w-0 truncate text-fg">{r.material.name} · {qtyText(r.excess_qty)} {r.material.unit} × {inr(r.rate)}</span>
                      <span className="whitespace-nowrap font-semibold tabular-nums text-fg">− {inr(r.amount)}</span>
                    </li>
                  ))}
                </ul>
              </Field>
            )}

            {totals && lines.length > 0 && <TotalsTable totals={totals} adjustments={adj.filter((r) => r.label.trim() && numOrNull(r.amount)).map((r) => ({ label: r.label.trim(), amount: (numOrNull(r.amount) || 0) * (r.way === 'less' ? -1 : 1) }))} />}

            <More open={Boolean(e.note)}>
              <Field label="Note" error={e.note}>
                <textarea rows={2} maxLength={1000} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
              </Field>
            </More>
          </>
        )}
      </div>
    </Drawer>
  );
}
