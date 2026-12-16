'use client';

import React from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import type { QsDebit, QsDebitContractor, QsDebitInput, QsDebitLabourer } from '../types/qs.types';
import { money } from '../utils/qs.utils';
import { Choice, Field, inputCls, MoneyInput } from './parts';

// Safety debits (fines) on a labour contractor and its labourers at the record's site. Recorded and reported only:
// Labour Payable does not change. Contract: QUALITY_SAFETY_DESIGN.md › Debits.

/** Most lines one record takes, and the largest amount of one line (₹10,00,000). */
export const MAX_DEBITS = 50;
export const MAX_DEBIT_AMOUNT = 1000000;

/** One line as the form holds it; `labourer` null = the contractor itself. */
export interface DebitLine { contractor: { id: number; name: string }; labourer: { id: number; name: string; code: string | null } | null; amount: number | null }

export const linesFrom = (debits: QsDebit[] | null | undefined): DebitLine[] =>
  (debits || []).map((d) => ({ contractor: { id: d.contractor.id, name: d.contractor.name }, labourer: d.labourer ? { ...d.labourer } : null, amount: d.amount }));
export const linesBody = (lines: DebitLine[]): QsDebitInput[] =>
  lines.map((l) => ({ contractor_id: l.contractor.id, labourer_id: l.labourer?.id ?? null, amount: Number(l.amount) }));
export const linesTotal = (lines: { amount: number | null }[]) => lines.reduce((a, l) => a + (Number(l.amount) || 0), 0);

/** Client checks of the lines (the server checks again): error keys `debits.<i>.amount`, as the server names them. */
export function debitErrors(lines: DebitLine[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (lines.length > MAX_DEBITS) e.debits = `Add at most ${MAX_DEBITS} debits`;
  lines.forEach((l, i) => {
    const n = l.amount === null ? NaN : Number(l.amount);
    if (!Number.isFinite(n) || n <= 0) e[`debits.${i}.amount`] = 'Enter an amount above 0';
    else if (n > MAX_DEBIT_AMOUNT) e[`debits.${i}.amount`] = `At most ${money(MAX_DEBIT_AMOUNT)}`;
  });
  return e;
}

const sameLine = (a: DebitLine, contractorId: number, labourerId: number | null) => a.contractor.id === contractorId && (a.labourer?.id ?? null) === labourerId;

/** The error of one line: its amount, contractor or labourer, or the line itself (debited twice). */
const lineError = (errors: Record<string, string>, i: number) => errors[`debits.${i}.amount`] || errors[`debits.${i}.contractor_id`] || errors[`debits.${i}.labourer_id`] || errors[`debits.${i}`];

/** Picks a contractor, then the contractor itself or some of its labourers, and one amount for each new line. */
function AddDebit({ siteId, lines, onAdd, onCancel }: { siteId: number; lines: DebitLine[]; onAdd: (add: DebitLine[]) => void; onCancel: () => void }) {
  const [contractors, setContractors] = React.useState<QsDebitContractor[] | null>(null);
  const [loadError, setLoadError] = React.useState('');
  const [contractorId, setContractorId] = React.useState<number | null>(null);
  const [who, setWho] = React.useState<'contractor' | 'labourers'>('contractor');
  const [q, setQ] = React.useState('');
  const [labourers, setLabourers] = React.useState<QsDebitLabourer[]>([]);
  const [searching, setSearching] = React.useState(false);
  const [picked, setPicked] = React.useState<QsDebitLabourer[]>([]);
  const [amount, setAmount] = React.useState<number | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    let live = true;
    api.debitContractors(siteId).then((r) => { if (live) setContractors(r.items); }).catch((e) => { if (live) setLoadError(messageOf(e)); });
    return () => { live = false; };
  }, [siteId]);

  React.useEffect(() => {
    if (!contractorId || who !== 'labourers') return undefined;
    let live = true;
    setSearching(true);
    const t = setTimeout(() => {
      api.debitLabourers(siteId, contractorId, q.trim())
        .then((r) => { if (live) { setLabourers(r.items); setErrors((e) => ({ ...e, search: '' })); } })
        .catch((e) => { if (live) setErrors((x) => ({ ...x, search: messageOf(e) })); })
        .finally(() => { if (live) setSearching(false); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [siteId, contractorId, who, q]);

  const contractor = contractors?.find((c) => c.id === contractorId) || null;
  const contractorTaken = contractorId !== null && lines.some((l) => sameLine(l, contractorId, null));
  const taken = (id: number) => contractorId !== null && lines.some((l) => sameLine(l, contractorId, id));
  const toggle = (l: QsDebitLabourer) => {
    setPicked((cur) => (cur.some((x) => x.id === l.id) ? cur.filter((x) => x.id !== l.id) : [...cur, l]));
    setErrors((e) => ({ ...e, labourers: '' }));
  };
  const pickContractor = (id: number | null) => { setContractorId(id); setPicked([]); setQ(''); setLabourers([]); setErrors({}); };

  const add = () => {
    const e: Record<string, string> = {};
    if (!contractor) e.contractor = 'Pick the contractor';
    else if (who === 'contractor' && contractorTaken) e.contractor = 'This contractor is already debited. Change the amount on its line';
    if (who === 'labourers' && contractor && !picked.length) e.labourers = 'Pick one or more labourers';
    if (amount === null || !(amount > 0)) e.amount = 'Enter an amount above 0';
    else if (amount > MAX_DEBIT_AMOUNT) e.amount = `At most ${money(MAX_DEBIT_AMOUNT)}`;
    const count = who === 'contractor' ? 1 : picked.length;
    if (!e.labourers && lines.length + count > MAX_DEBITS) e.labourers = `At most ${MAX_DEBITS} debits on one record`;
    setErrors(e);
    if (Object.values(e).some(Boolean) || !contractor) return;
    const base = { id: contractor.id, name: contractor.name };
    onAdd(who === 'contractor'
      ? [{ contractor: base, labourer: null, amount }]
      : picked.map((l) => ({ contractor: base, labourer: { id: l.id, name: l.name, code: l.code }, amount })));
  };

  return (
    <div className="space-y-3 rounded-lg border border-fg/30 bg-surface p-3">
      <Field label="Contractor" required error={errors.contractor || loadError}>
        {contractors && !contractors.length ? (
          <p className="text-xs text-fg-muted">No labour contractor works at this site.</p>
        ) : (
          <select value={contractorId ?? ''} onChange={(e) => pickContractor(e.target.value ? Number(e.target.value) : null)} disabled={!contractors} aria-label="Contractor"
            aria-invalid={Boolean(errors.contractor)} className={inputCls(errors.contractor || loadError)}>
            <option value="">{contractors ? 'Pick the contractor' : 'Loading contractors…'}</option>
            {(contractors || []).map((c) => <option key={c.id} value={c.id}>{c.name} · {c.labour_count} labour</option>)}
          </select>
        )}
      </Field>

      {contractor && (
        <>
          <Field label="Debit">
            <Choice<'contractor' | 'labourers'> ariaLabel="Who is debited" value={who} onChange={(v) => { setWho(v); setErrors({}); }}
              options={[{ value: 'contractor', label: 'Contractor' }, { value: 'labourers', label: 'Labourers' }]} />
          </Field>
          {who === 'labourers' && (
            <Field label={picked.length ? `Labourers (${picked.length} picked)` : 'Labourers'} required error={errors.labourers || errors.search}
              hint={contractor.labour_count ? undefined : 'This contractor has no active labour at this site.'}>
              <div className={cx('rounded-lg border', errors.labourers ? 'border-[var(--tt-danger)]' : 'border-line')}>
                <span className="flex items-center gap-2 border-b border-line px-3">
                  <Search className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />
                  <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or code" aria-label="Search labourers"
                    className="h-9 w-full min-w-0 border-none bg-transparent p-0 text-sm text-fg outline-none placeholder:text-fg-subtle focus:ring-0" />
                </span>
                <ul className="max-h-56 overflow-y-auto py-1">
                  {searching && !labourers.length && <li className="px-3 py-2 text-xs text-fg-muted">Searching…</li>}
                  {!searching && !labourers.length && <li className="px-3 py-2 text-xs text-fg-muted">No labourer matches</li>}
                  {labourers.map((l) => {
                    const on = picked.some((x) => x.id === l.id);
                    const done = taken(l.id);
                    return (
                      <li key={l.id}>
                        <button type="button" disabled={done} onClick={() => toggle(l)} aria-pressed={on}
                          className="flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-bg-subtle disabled:cursor-not-allowed disabled:opacity-50">
                          <span className={cx('flex h-4 w-4 shrink-0 items-center justify-center rounded border', on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line')}>
                            {on && <Check className="h-3 w-3" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-medium text-fg">{l.name}</span>
                            <span className="block truncate text-[11px] text-fg-muted">{[l.code, l.category, done ? 'already debited' : null].filter(Boolean).join(' · ') || ' '}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </Field>
          )}
          <Field label={who === 'labourers' && picked.length > 1 ? 'Amount for each' : 'Amount'} required error={errors.amount}
            hint={who === 'labourers' && picked.length > 1 ? `${picked.length} lines of this amount; change any line after adding.` : undefined}>
            <MoneyInput value={amount} onChange={(v) => { setAmount(v); setErrors((e) => ({ ...e, amount: '' })); }} error={errors.amount} ariaLabel="Debit amount" />
          </Field>
        </>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Btn size="sm" variant="secondary" onClick={onCancel}>Cancel</Btn>
        <Btn size="sm" icon={Plus} onClick={add} disabled={!contractor}>{who === 'labourers' && picked.length > 1 ? `Add ${picked.length} debits` : 'Add debit'}</Btn>
      </div>
    </div>
  );
}

/**
 * The Debit section of a Safety record's form: the lines (contractor, labourer or "Contractor", amount), each removable,
 * the total, and "Add debit". Errors come as `debits.<i>.<field>` and show on that line.
 */
export function DebitEditor({ label, siteId, lines, onChange, errors, onClearErrors }: {
  label: string; siteId: number | null; lines: DebitLine[]; onChange: (v: DebitLine[]) => void;
  errors: Record<string, string>; onClearErrors: () => void;
}) {
  const [adding, setAdding] = React.useState(false);
  React.useEffect(() => { setAdding(false); }, [siteId]);
  // Removing a line moves the ones after it: every line error is cleared then.
  const remove = (i: number) => { onChange(lines.filter((_, j) => j !== i)); onClearErrors(); };
  const setAmount = (i: number, v: number | null) => { onChange(lines.map((l, j) => (j === i ? { ...l, amount: v } : l))); onClearErrors(); };
  const top = errors.debits;
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-fg sm:text-[13px]">{label}</span>
        {lines.length > 0 && <span className="text-xs text-fg-muted">Total <span className="font-semibold tabular-nums text-fg">{money(linesTotal(lines))}</span></span>}
      </div>
      {lines.length > 0 && (
        <ul className={cx('divide-y divide-line rounded-lg border', top ? 'border-[var(--tt-danger)]' : 'border-line')}>
          {lines.map((l, i) => {
            const err = lineError(errors, i);
            return (
              <li key={`${l.contractor.id}-${l.labourer?.id ?? 0}`} className="px-3 py-2">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-fg">{l.labourer ? l.labourer.name : 'Contractor'}{l.labourer?.code && <span className="font-normal text-fg-muted"> · {l.labourer.code}</span>}</p>
                    <p className="truncate text-[11px] text-fg-muted">{l.contractor.name}</p>
                  </div>
                  <div className="w-32 shrink-0"><MoneyInput value={l.amount} onChange={(v) => setAmount(i, v)} error={err} ariaLabel={`Amount for ${l.labourer?.name || l.contractor.name}`} /></div>
                  <button type="button" onClick={() => remove(i)} aria-label={`Remove debit of ${l.labourer?.name || l.contractor.name}`} className="rounded-md p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><X className="h-4 w-4" /></button>
                </div>
                {err && <p role="alert" className="mt-1 text-xs font-medium text-[var(--tt-danger)]">{err}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {top && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{top}</p>}
      {!siteId ? <p className="text-[11px] text-fg-muted">Pick the site first.</p>
        : adding ? <AddDebit siteId={siteId} lines={lines} onCancel={() => setAdding(false)} onAdd={(add) => { onChange([...lines, ...add]); onClearErrors(); setAdding(false); }} />
          : (
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" variant="secondary" icon={Plus} onClick={() => setAdding(true)} disabled={lines.length >= MAX_DEBITS}>Add debit</Btn>
              <span className="text-[11px] text-fg-muted">{lines.length ? 'Recorded for reports; labour pay does not change.' : 'Optional. Fine the contractor or its labourers; labour pay does not change.'}</span>
            </div>
          )}
    </div>
  );
}

/** A record's debit lines, read only, with the total. */
export function DebitList({ debits }: { debits: QsDebit[] }) {
  return (
    <div>
      <ul className="divide-y divide-line">
        {debits.map((d, i) => (
          <li key={`${i}-${d.contractor.id}-${d.labourer?.id ?? 0}`} className="flex items-center justify-between gap-3 py-2 first:pt-0">
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-fg">{d.labourer ? d.labourer.name : 'Contractor'}{d.labourer?.code && <span className="font-normal text-fg-muted"> · {d.labourer.code}</span>}</span>
              <span className="block truncate text-[11px] text-fg-muted">{d.contractor.name}</span>
            </span>
            <span className="shrink-0 text-sm tabular-nums text-fg">{money(d.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-1 flex items-center justify-between border-t border-line pt-2 text-sm"><span className="font-semibold text-fg">Total</span><span className="font-bold tabular-nums text-fg">{money(linesTotal(debits))}</span></p>
    </div>
  );
}
