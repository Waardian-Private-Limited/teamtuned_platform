'use client';

import React from 'react';
import { Check, Search, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Dialog } from '@/components/ui/Dialog';
import { orgToday } from '@/lib/datetime';
import { Btn, IconBtn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls } from '@/features/quality-safety/components/parts';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import type { BillingMode, ContractForm, Direction } from '../../api/commercial.api';
import { DIRECTION_HINT, DIRECTION_LABEL, inr, MODE_HINT, MODE_LABEL, numOrNull, pctText, sourceText } from '../../constants/commercial.constants';
import { Chips, More, PickOne } from '../ui';
import type { Draft, ItemDraft } from './contractDraft';
import { NumInput, RupeeInput } from './parts';

type Errs = Record<string, string>;
interface StepProps { d: Draft; set: (p: Partial<Draft>) => void; errors: Errs; clear: (...k: string[]) => void; form: ContractForm | null }

/** A big two-or-three-way choice with a line under each option. */
function BigChoice<T extends string>({ value, options, onChange, disabled, error, label }: {
  value: T; options: { value: T; label: string; hint: string }[]; onChange: (v: T) => void; disabled?: boolean; error?: string; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cx('grid gap-2', options.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} disabled={disabled && !on} onClick={() => onChange(o.value)}
            className={cx('flex min-h-[4.5rem] flex-col items-start justify-center gap-0.5 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40',
              on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : error ? 'border-[var(--tt-danger)] bg-surface text-fg' : 'border-line bg-surface text-fg hover:bg-bg-subtle')}>
            <span className="flex items-center gap-1.5 text-sm font-bold">{on && <Check className="h-4 w-4" />}{o.label}</span>
            <span className={cx('text-[11px]', on ? 'opacity-80' : 'text-fg-muted')}>{o.hint}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---------- 1 Who

export function WhoStep({ d, set, errors, clear, form, fixedDirection, sites, onSite }: StepProps & {
  fixedDirection: boolean; sites: { id: number; name: string }[] | null; onSite: (id: number) => void;
}) {
  const parties = d.direction === 'receivable' ? form?.customers || [] : form?.contractors || [];
  return (
    <>
      {sites && sites.length > 1 && (
        <Field label="Site" required error={errors.site_id}>
          <PickOne<number> label="Site" value={d.site_id} error={errors.site_id} many={8} placeholder="Pick the site" options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => { onSite(v); clear('site_id'); }} />
        </Field>
      )}
      <Field label="Who bills whom" required error={errors.direction} hint={fixedDirection ? 'Fixed once the contract is made' : undefined}>
        <BigChoice<Direction> label="Who bills whom" value={d.direction} disabled={fixedDirection} error={errors.direction}
          options={(['receivable', 'payable'] as Direction[]).map((v) => ({ value: v, label: DIRECTION_LABEL[v], hint: DIRECTION_HINT[v] }))}
          onChange={(v) => { if (v !== d.direction) { set({ direction: v, party_id: null }); clear('direction', 'party_id'); } }} />
      </Field>
      {d.site_id && (
        <Field label={d.direction === 'receivable' ? 'Client' : 'Contractor or supplier'} required error={errors.party_id}
          hint={form && !parties.length ? `No ${d.direction === 'receivable' ? 'customers' : 'contractors, suppliers, consultants or labs'} at this site yet. Add them in BMS settings › Parties.` : undefined}>
          {!form ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
            : parties.length > 0 && <PickOne<number> label="Company" value={d.party_id} error={errors.party_id} many={10} placeholder="Pick the company" options={parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { set({ party_id: v }); clear('party_id'); }} />}
        </Field>
      )}
      <Field label="Title" required error={errors.title}>
        <input value={d.title} maxLength={200} onChange={(e) => { set({ title: e.target.value }); clear('title'); }} aria-label="Title" placeholder="RCC work Tower A" className={inputCls(errors.title)} />
      </Field>
      <Field label="Contract number" error={errors.number} hint="Leave empty for an automatic number">
        <input value={d.number} maxLength={60} onChange={(e) => { set({ number: e.target.value }); clear('number'); }} aria-label="Contract number" placeholder="Automatic" className={`${inputCls(errors.number)} sm:max-w-xs`} />
      </Field>
    </>
  );
}

// ---------- 2 How it is paid

/** Asked when the rate of an item already in the contract changes. */
function RateDateDialog({ item, code, onClose, onPick }: { item: ItemDraft; code: string; onClose: () => void; onPick: (from: string) => void }) {
  const [date, setDate] = React.useState(orgToday());
  const base = item.base!;
  return (
    <Dialog open onClose={onClose} title={`New rate for ${code}: from which date?`} maxWidthClassName="max-w-md"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <Btn variant="secondary" onClick={() => onPick(base.from_date)}>Correct the old rate</Btn>
          <Btn className="h-10 px-4" disabled={!date} onClick={() => onPick(date)}>From this date</Btn>
        </div>
      )}>
      <div className="space-y-4 text-sm">
        <p className="text-fg-muted">The rate was {inr(base.rate)} from {shortDate(base.from_date)}. The new rate {inr(numOrNull(item.rate))} counts from:</p>
        <input type="date" value={date} min={base.from_date} onChange={(e) => setDate(e.target.value)} aria-label="From date" className={`${inputCls()} h-12 sm:max-w-xs`} />
        <p className="text-[11px] text-fg-muted">The old rate is kept for work before that date. To fix a wrong rate instead, pick Correct the old rate.</p>
      </div>
    </Dialog>
  );
}

function ItemsPart({ d, set, errors, clear, form }: StepProps) {
  const [q, setQ] = React.useState('');
  const [asking, setAsking] = React.useState<number | null>(null);
  const boq = form?.boq || [];
  const byId = new Map(boq.map((b) => [b.id, b]));
  const picked = new Set(d.items.map((i) => i.boq_item_id));
  const term = q.trim().toLowerCase();
  const choices = boq.filter((b) => !picked.has(b.id) && (!term || `${b.code} ${b.description}`.toLowerCase().includes(term)));
  const setItem = (i: number, p: Partial<ItemDraft>) => set({ items: d.items.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const add = (id: number) => { const b = byId.get(id); set({ items: [...d.items, { boq_item_id: id, rate: b?.rate === null || b?.rate === undefined ? '' : String(b.rate), from_date: '', cap: '' }] }); clear('items'); };
  const remove = (i: number) => { set({ items: d.items.filter((_, j) => j !== i) }); clear('items'); };
  const rateDone = (i: number) => {
    const it = d.items[i];
    if (it.base && numOrNull(it.rate) !== it.base.rate && it.from_date === it.base.from_date && numOrNull(it.rate) !== null) setAsking(i);
  };

  return (
    <div className="space-y-3">
      <p className="text-xs font-semibold text-fg sm:text-[13px]">Items, quantity × rate <span className="font-normal text-fg-muted">· {d.items.length} picked</span></p>
      {d.items.length > 0 && (
        <ul className="divide-y divide-line/60 rounded-lg border border-line">
          {d.items.map((it, i) => {
            const b = byId.get(it.boq_item_id);
            const e = (f: string) => errors[`items.${i}.${f}`];
            const changed = it.base && numOrNull(it.rate) !== it.base.rate;
            return (
              <li key={it.boq_item_id} className="grid gap-2 p-3 sm:grid-cols-[1fr_9rem_9.5rem_8rem_auto] sm:items-start">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-fg">{b?.code || `#${it.boq_item_id}`} <span className="font-normal text-fg-muted">· {b?.unit}</span></p>
                  <p className="truncate text-[11px] text-fg-muted" title={b?.description}>{b?.description || 'Not in the BOQ any more'}</p>
                  {b && <p className="text-[10px] text-fg-muted">{sourceText(b.source, b.grade)}</p>}
                  {e('boq_item_id') && <p className="text-xs font-medium text-[var(--tt-danger)]">{e('boq_item_id')}</p>}
                </div>
                <Field label={`Rate${b ? ` per ${b.unit}` : ''}`} error={e('rate')} hint={changed && it.from_date ? `From ${shortDate(it.from_date)}` : undefined}>
                  <div onBlur={() => rateDone(i)}>
                    <RupeeInput value={it.rate} onChange={(v) => { setItem(i, { rate: v }); clear(`items.${i}.rate`); }} error={e('rate')} label={`Rate of ${b?.code}`} />
                  </div>
                </Field>
                <Field label="From date" error={e('from_date')} hint={!it.from_date ? 'Start of contract' : undefined}>
                  <input type="date" value={it.from_date} onChange={(ev) => { setItem(i, { from_date: ev.target.value }); clear(`items.${i}.from_date`); }} aria-label={`From date of ${b?.code}`} className={inputCls(e('from_date'))} />
                </Field>
                <Field label="Quantity cap" error={e('quantity_cap')} hint={!it.cap ? 'No cap' : undefined}>
                  <NumInput value={it.cap} onChange={(v) => { setItem(i, { cap: v }); clear(`items.${i}.quantity_cap`); }} error={e('quantity_cap')} label={`Quantity cap of ${b?.code}`} suffix={b?.unit} />
                </Field>
                <div className="sm:pt-6"><IconBtn label={`Remove ${b?.code}`} onClick={() => remove(i)}><Trash2 className="h-4 w-4" /></IconBtn></div>
              </li>
            );
          })}
        </ul>
      )}
      {errors.items && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors.items}</p>}
      <div className="rounded-lg border border-line">
        <div className="flex h-10 items-center gap-2 border-b border-line px-3">
          <Search className="h-3.5 w-3.5 text-fg-subtle" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a BOQ item to add" aria-label="Find a BOQ item" className="w-full border-none bg-transparent text-sm outline-none focus:ring-0" />
        </div>
        <ul className="max-h-64 overflow-y-auto">
          {!form ? <li className="p-3"><div className="h-8 animate-pulse rounded bg-bg-subtle" /></li>
            : !boq.length ? <li className="p-3 text-xs text-fg-muted">The BOQ of this site is empty. Add items on the BOQ page first.</li>
              : !choices.length ? <li className="p-3 text-xs text-fg-muted">{term ? 'Nothing matches.' : 'Every BOQ item is picked.'}</li>
                : choices.map((b) => (
                  <li key={b.id}>
                    <button type="button" onClick={() => add(b.id)} className="flex min-h-11 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-bg-subtle">
                      <span className="w-14 shrink-0 text-xs font-semibold text-fg">{b.code}</span>
                      <span className="min-w-0 flex-1 truncate text-xs text-fg">{b.description}</span>
                      <span className="shrink-0 text-[11px] tabular-nums text-fg-muted">{b.rate === null ? 'No rate' : `${inr(b.rate)} / ${b.unit}`}</span>
                      <span className="shrink-0 text-xs font-semibold text-fg">Add</span>
                    </button>
                  </li>
                ))}
        </ul>
      </div>
      {asking !== null && d.items[asking] && (
        <RateDateDialog item={d.items[asking]} code={byId.get(d.items[asking].boq_item_id)?.code || ''}
          onClose={() => { const b = d.items[asking].base; if (b) setItem(asking, { rate: String(b.rate) }); setAsking(null); }}
          onPick={(from) => { setItem(asking, { from_date: from }); setAsking(null); }} />
      )}
    </div>
  );
}

function StagesPart({ d, set, errors, clear, form }: StepProps) {
  const stages = (form?.stages || []).filter((s) => !d.location_ids.length || !s.location_ids || s.location_ids.some((l) => d.location_ids.includes(l)));
  const flows = [...new Map(stages.map((s) => [s.workflow.id, s.workflow])).values()];
  const total = Object.entries(d.stages).reduce((a, [, v]) => a + (Number(v) || 0), 0);
  const slab = numOrNull(d.level_value);
  const towers = (form?.locations || []).filter((l) => !d.location_ids.length || d.location_ids.includes(l.id));
  const setPct = (id: number, v: string) => { set({ stages: { ...d.stages, [id]: v } }); clear(`stage.${id}`, 'stages'); };
  const overrides = Object.values(d.level_values).some((v) => v.trim() !== '');

  return (
    <div className="space-y-4">
      <Field label="Value of one slab" required error={errors.level_value} hint="What one level is worth under this contract; stage shares are parts of it">
        <RupeeInput value={d.level_value} onChange={(v) => { set({ level_value: v }); clear('level_value'); }} error={errors.level_value} label="Value of one slab" placeholder="100000" className="h-12 sm:max-w-xs" />
      </Field>
      {towers.length > 1 && (
        <More label="Different value at some towers" open={overrides || Object.keys(errors).some((k) => k.startsWith('level_values'))}>
          <div className="grid gap-3 sm:grid-cols-2">
            {towers.map((t) => (
              <Field key={t.id} label={t.name} error={errors[`level_values.${t.id}`]} hint={!d.level_values[t.id] ? `Same as the rest${slab ? ` (${inr(slab)})` : ''}` : undefined}>
                <RupeeInput value={d.level_values[t.id] || ''} onChange={(v) => { set({ level_values: { ...d.level_values, [t.id]: v } }); clear(`level_values.${t.id}`); }}
                  error={errors[`level_values.${t.id}`]} label={`Value of one slab at ${t.name}`} placeholder={slab ? String(slab) : '0'} />
              </Field>
            ))}
          </div>
        </More>
      )}
      <div>
        <p className="mb-1.5 text-xs font-semibold text-fg sm:text-[13px]">Share of the slab value paid at each stage</p>
        {!form ? <div className="h-24 animate-pulse rounded-lg bg-bg-subtle" />
          : !stages.length ? <p className="text-xs text-fg-muted">No workflow stages at this site yet. Switch them on in BMS settings › Site setup.</p> : (
            <div className={cx('rounded-lg border', errors.stages ? 'border-[var(--tt-danger)]' : 'border-line')}>
              {flows.map((w) => (
                <div key={w.id} className="border-b border-line/60 last:border-b-0">
                  <p className="bg-bg-subtle px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{w.name}</p>
                  <ul className="divide-y divide-line/40">
                    {stages.filter((s) => s.workflow.id === w.id).map((s) => {
                      const v = d.stages[s.id] ?? '';
                      const err = errors[`stage.${s.id}.pct`] || errors[`stage.${s.id}.stage_id`];
                      return (
                        <li key={s.id} className="grid grid-cols-[1fr_7rem] items-start gap-3 px-3 py-2 sm:grid-cols-[1fr_7rem_8rem]">
                          <div className="min-w-0 pt-2">
                            <p className="truncate text-xs font-semibold text-fg">{s.name}</p>
                            {s.per === 'pour' && <p className="text-[10px] text-fg-muted">Counted per pour</p>}
                            {err && <p className="text-xs font-medium text-[var(--tt-danger)]">{err}</p>}
                          </div>
                          <NumInput value={v} onChange={(x) => setPct(s.id, x)} error={err} label={`Share of ${s.name}`} placeholder="—" suffix="%" />
                          <p className="hidden pt-2.5 text-right text-xs tabular-nums text-fg-muted sm:block">{slab && Number(v) ? inr((slab * Number(v)) / 100) : ''}</p>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
              <div className="flex items-center justify-between border-t border-line px-3 py-2">
                <span className="text-xs font-semibold text-fg">Total</span>
                <span className={cx('text-sm font-bold tabular-nums', total > 100.001 ? 'text-[var(--tt-danger)]' : 'text-fg')}>{pctText(total)}{total < 100 && total > 0 ? <span className="text-xs font-normal text-fg-muted"> · {pctText(100 - total)} left</span> : null}</span>
              </div>
            </div>
          )}
        {errors.stages && <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--tt-danger)]">{errors.stages}</p>}
      </div>
    </div>
  );
}

export function PayStep(p: StepProps) {
  const { d, set, clear, errors } = p;
  return (
    <>
      <Field label="How it is paid" required error={errors.billing_mode}>
        <BigChoice<BillingMode> label="How it is paid" value={d.billing_mode} error={errors.billing_mode}
          options={(['item', 'stage', 'both'] as BillingMode[]).map((v) => ({ value: v, label: MODE_LABEL[v], hint: MODE_HINT[v] }))}
          onChange={(v) => { set({ billing_mode: v }); clear('billing_mode'); }} />
      </Field>
      {d.billing_mode !== 'stage' && <ItemsPart {...p} />}
      {d.billing_mode !== 'item' && <StagesPart {...p} />}
    </>
  );
}

// ---------- 3 Terms

export function TermsStep({ d, set, errors, clear, form }: StepProps) {
  const pct = (key: 'retention_pct' | 'gst_pct' | 'tds_pct' | 'advance_recovery_pct', label: string, hint?: string) => (
    <Field label={label} error={errors[key]} hint={hint}>
      <NumInput value={d[key]} onChange={(v) => { set({ [key]: v } as Partial<Draft>); clear(key); }} error={errors[key]} label={label} suffix="%" placeholder="0" className="sm:max-w-[10rem]" />
    </Field>
  );
  const locations = form?.locations || [];
  const workTypes = [...new Set([...(form?.work_types || []), ...d.work_types])];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        {pct('retention_pct', 'Retention', 'Held back from each bill')}
        {pct('gst_pct', 'GST')}
        {pct('tds_pct', 'TDS')}
      </div>
      <Field label="Start date" error={errors.start_date} hint="Item rates count from this date unless you say otherwise">
        <input type="date" value={d.start_date} onChange={(e) => { set({ start_date: e.target.value }); clear('start_date'); }} aria-label="Start date" className={`${inputCls(errors.start_date)} sm:max-w-xs`} />
      </Field>
      {locations.length > 1 && (
        <Field label="Towers and areas" error={errors.location_ids} hint={d.location_ids.length ? undefined : 'None picked: every tower and area'}>
          <Chips<string> label="Towers and areas" value={d.location_ids} error={errors.location_ids} options={locations.map((l) => ({ value: l.id, label: l.name }))}
            onChange={(v) => { set({ location_ids: v }); clear('location_ids'); }} />
        </Field>
      )}
      {workTypes.length > 0 && (
        <Field label="Work types" error={errors.work_types}>
          <Chips<string> label="Work types" value={d.work_types} options={workTypes.map((w) => ({ value: w, label: w }))} onChange={(v) => { set({ work_types: v }); clear('work_types'); }} />
        </Field>
      )}
      <More open={Boolean(d.retention_terms || d.advance_amount || d.end_date || d.note || errors.retention_terms || errors.advance_amount || errors.advance_recovery_pct || errors.end_date || errors.note)}>
        <Field label="Retention terms" error={errors.retention_terms}>
          <input value={d.retention_terms} maxLength={300} onChange={(e) => { set({ retention_terms: e.target.value }); clear('retention_terms'); }} aria-label="Retention terms" placeholder="Half at handover, half after 12 months" className={inputCls(errors.retention_terms)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Advance" error={errors.advance_amount}>
            <RupeeInput value={d.advance_amount} onChange={(v) => { set({ advance_amount: v }); clear('advance_amount'); }} error={errors.advance_amount} label="Advance" />
          </Field>
          {pct('advance_recovery_pct', 'Advance recovered from each bill')}
        </div>
        <Field label="End date" error={errors.end_date}>
          <input type="date" value={d.end_date} min={d.start_date || undefined} onChange={(e) => { set({ end_date: e.target.value }); clear('end_date'); }} aria-label="End date" className={`${inputCls(errors.end_date)} sm:max-w-xs`} />
        </Field>
        <Field label="Note" error={errors.note}>
          <textarea rows={2} maxLength={2000} value={d.note} onChange={(e) => { set({ note: e.target.value }); clear('note'); }} aria-label="Note" className={areaCls(errors.note)} />
        </Field>
      </More>
    </>
  );
}
