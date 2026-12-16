'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Switch } from '@/components/ui/Switch';
import { Btn } from '@/features/performance/components/ui';
import { Choice, inputCls } from '@/features/quality-safety/components/parts';
import type { ChecklistItem, ItemType, PhotoRule } from '../../api/setup.api';
import { ITEM_TYPES, PHOTO_RULES } from '../../constants/inspections.constants';

/** An item as the editor holds it: numbers as typed. */
export interface ItemDraft { id?: string; text: string; type: ItemType; major: boolean; min: string; max: string; unit: string; photo: PhotoRule; help?: string; key: string }

let seq = 0;
const key = () => `n${(seq += 1)}`;

export const newItem = (): ItemDraft => ({ text: '', type: 'check', major: false, min: '', max: '', unit: '', photo: 'not_ok', key: key() });
export const toItemDrafts = (items: ChecklistItem[]): ItemDraft[] => items.map((it) => ({
  id: it.id, text: it.text, type: it.type, major: Boolean(it.major), min: it.min === null || it.min === undefined ? '' : String(it.min),
  max: it.max === null || it.max === undefined ? '' : String(it.max), unit: it.unit || '', photo: it.photo, help: it.help, key: it.id || key(),
}));
const n = (v: string) => (v.trim() === '' ? null : Number(v));
export const itemsBody = (items: ItemDraft[]): ChecklistItem[] => items.map((d) => ({
  ...(d.id ? { id: d.id } : {}), text: d.text.trim(), type: d.type,
  // Only an OK-check or a number can be Not OK.
  major: (d.type === 'check' || d.type === 'number') && d.major,
  ...(d.type === 'number' ? { min: n(d.min), max: n(d.max), unit: d.unit.trim() || null } : {}),
  photo: d.type === 'photo' ? 'always' : d.photo,
  ...(d.help ? { help: d.help } : {}),
}));

/** Local checks, keyed as the server keys them (`items.<i>.text|min|max`). */
export function itemErrors(items: ItemDraft[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (!items.length) e.items = 'Add at least one check';
  items.forEach((d, i) => {
    if (!d.text.trim()) e[`items.${i}.text`] = 'Write what to check';
    if (d.type === 'number') {
      const lo = n(d.min);
      const hi = n(d.max);
      if (lo !== null && !Number.isFinite(lo)) e[`items.${i}.min`] = 'Write a number';
      if (hi !== null && !Number.isFinite(hi)) e[`items.${i}.max`] = 'Write a number';
      if (lo !== null && hi !== null && Number.isFinite(lo) && Number.isFinite(hi) && lo > hi) e[`items.${i}.max`] = 'Must be more than the lowest';
    }
  });
  return e;
}

/**
 * The checks of a checklist, one row each: what to check, how it is answered, whether a Not OK stops the work, the
 * allowed range of a number, and when a photo is needed. Move up / down, delete, add.
 */
export function ChecklistItems({ items, onChange, errors, readOnly }: { items: ItemDraft[]; onChange: (v: ItemDraft[]) => void; errors: Record<string, string>; readOnly?: boolean }) {
  const set = (i: number, patch: Partial<ItemDraft>) => onChange(items.map((d, j) => (j === i ? { ...d, ...patch } : d)));
  const move = (i: number, by: number) => {
    const next = [...items];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const err = (i: number, f: string) => errors[`items.${i}.${f}`];
  const iconBtn = 'flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg disabled:opacity-30';

  return (
    <div className="space-y-2">
      {errors.items && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors.items}</p>}
      <ol className="space-y-2">
        {items.map((d, i) => {
          const canFail = d.type === 'check' || d.type === 'number';
          const rangeErr = err(i, 'min') || err(i, 'max');
          return (
            <li key={d.key} className={cx('space-y-3 rounded-lg border p-3', err(i, 'text') || rangeErr ? 'border-[var(--tt-danger)]/50' : 'border-line')}>
              <div className="flex items-start gap-2">
                <span className="mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-bg-subtle text-[11px] font-bold text-fg">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <input value={d.text} maxLength={200} disabled={readOnly} onChange={(e) => set(i, { text: e.target.value })} aria-label={`Check ${i + 1}`} aria-invalid={Boolean(err(i, 'text'))}
                    placeholder="What to check, e.g. Cover blocks placed" className={inputCls(err(i, 'text'))} />
                  {err(i, 'text') && <p role="alert" className="mt-1 text-xs font-medium text-[var(--tt-danger)]">{err(i, 'text')}</p>}
                </div>
                {!readOnly && (
                  <div className="flex shrink-0">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)} className={iconBtn}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" aria-label="Delete check" onClick={() => onChange(items.filter((_, j) => j !== i))} className={iconBtn}><Trash2 className="h-4 w-4" /></button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pl-8">
                <Choice<ItemType> ariaLabel={`Check ${i + 1} answer`} value={d.type} options={ITEM_TYPES}
                  onChange={(type) => !readOnly && set(i, { type, photo: type === 'photo' ? 'always' : type === 'text' ? 'never' : d.photo === 'always' || d.photo === 'never' ? d.photo : 'not_ok' })} />
                {canFail && (
                  <label className="flex items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]">
                    <Switch checked={d.major} onChange={(major) => set(i, { major })} label={`Check ${i + 1} stops the work if Not OK`} disabled={readOnly} />
                    Stops the work if Not OK
                  </label>
                )}
              </div>

              {d.type === 'number' && (
                <div className="pl-8">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-fg-muted">Allowed</span>
                    <input type="number" inputMode="decimal" value={d.min} disabled={readOnly} onChange={(e) => set(i, { min: e.target.value })} aria-label={`Check ${i + 1} lowest`} placeholder="Lowest" className={cx(inputCls(err(i, 'min')), 'w-24')} />
                    <span className="text-xs text-fg-muted">to</span>
                    <input type="number" inputMode="decimal" value={d.max} disabled={readOnly} onChange={(e) => set(i, { max: e.target.value })} aria-label={`Check ${i + 1} highest`} placeholder="Highest" className={cx(inputCls(err(i, 'max')), 'w-24')} />
                    <input value={d.unit} maxLength={12} disabled={readOnly} onChange={(e) => set(i, { unit: e.target.value })} aria-label={`Check ${i + 1} unit`} placeholder="Unit: mm" className={cx(inputCls(), 'w-24')} />
                  </div>
                  {rangeErr ? <p role="alert" className="mt-1 text-xs font-medium text-[var(--tt-danger)]">{rangeErr}</p>
                    : <p className="mt-1 text-[11px] text-fg-muted">Outside this range is Not OK. Leave one side empty for no limit.</p>}
                </div>
              )}

              {d.type !== 'photo' && (
                <div className="flex flex-wrap items-center gap-2 pl-8">
                  <span className="text-xs text-fg-muted">Photo</span>
                  <Choice<PhotoRule> ariaLabel={`Check ${i + 1} photo`} value={d.photo}
                    options={canFail ? PHOTO_RULES : PHOTO_RULES.filter((p) => p.value !== 'not_ok')} onChange={(photo) => !readOnly && set(i, { photo })} />
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {!readOnly && <Btn variant="secondary" icon={Plus} onClick={() => onChange([...items, newItem()])}>Add check</Btn>}
    </div>
  );
}
