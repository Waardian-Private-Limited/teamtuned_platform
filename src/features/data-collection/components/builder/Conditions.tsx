'use client';

import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import * as api from '../../api/dc.api';
import { Btn, Checkbox, inputCls } from '../shared/Ui';
import { OPS } from '../../constants/dc.constants';
import { showMatch, showRules } from '../../utils/schema';
import type { FieldDef, PlaceOptions, ShowRule, ShowWhen } from '../../types/dc.types';

// "Show only when…" for a field, subform or whole section: one or more conditions on fields above it,
// matched all or any. One condition is stored in the plain shape older apps understand.
// On a place field the value is the kind of place ("site" / "other") or one place ("site:98"); "is one of" takes a mix.

const MAX_RULES = 10;
const NO_VALUE_OPS = ['filled', 'empty'];
const PLACE_OPS: { value: ShowRule['op']; label: string }[] = [
  { value: 'eq', label: 'is' }, { value: 'neq', label: 'is not' }, { value: 'in', label: 'is one of' }, { value: 'filled', label: 'is filled' }, { value: 'empty', label: 'is empty' },
];
const yes = (v: unknown) => v === true || v === 'true';

// Every site and other location, loaded once per page for place rules.
let placeLoad: Promise<PlaceOptions> | null = null;
function usePlaceOptions(on: boolean): PlaceOptions | null {
  const [data, setData] = useState<PlaceOptions | null>(null);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    placeLoad = placeLoad || api.placeOptions();
    placeLoad.then((r) => { if (live) setData(r); }).catch(() => { placeLoad = null; });
    return () => { live = false; };
  }, [on]);
  return data;
}

interface Choice { value: string; label: string; group: string }
/** What a place rule can name: the kinds the field offers, then each place of those kinds. */
function placeChoices(cond: FieldDef, opts: PlaceOptions | null): Choice[] {
  const src = cond.config?.sources || ['site'];
  const out: Choice[] = [];
  if (src.includes('site')) out.push({ value: 'site', label: 'a site', group: 'Kind of place' });
  if (src.includes('other')) out.push({ value: 'other', label: 'an other location', group: 'Kind of place' });
  if (src.includes('site')) for (const p of opts?.sites || []) out.push({ value: `site:${p.id}`, label: p.code ? `${p.name} (${p.code})` : p.name, group: 'Sites' });
  if (src.includes('other')) for (const p of opts?.other_locations || []) out.push({ value: `other:${p.id}`, label: p.name, group: 'Other locations' });
  return out;
}
const placeText = (choices: Choice[], v: unknown) => {
  const one = (x: unknown) => choices.find((c) => c.value === String(x))?.label || String(x ?? '');
  return Array.isArray(v) ? v.map(one).join(', ') : one(v);
};

function valueText(cond: FieldDef | undefined, v: unknown, places: PlaceOptions | null): string {
  if (cond?.type === 'place') return placeText(placeChoices(cond, places), v);
  if (cond?.type === 'yes_no') return yes(v) ? 'Yes' : 'No';
  return cond?.options?.find((o) => o.value === v)?.label ?? String(v ?? '');
}

/** "Equipment" is "Pump" and "Pressure" is above "10". */
function sentence(rules: ShowRule[], match: 'all' | 'any', above: FieldDef[], places: PlaceOptions | null): string {
  return rules.map((r) => {
    const cond = above.find((a) => a.key === r.field);
    const op = (cond?.type === 'place' ? PLACE_OPS : OPS).find((o) => o.value === r.op)?.label.toLowerCase() || r.op;
    return `“${cond?.label || r.field}” ${op}${NO_VALUE_OPS.includes(r.op) ? '' : ` “${valueText(cond, r.value, places)}”`}`;
  }).join(match === 'any' ? ' or ' : ' and ');
}

/** Value of a rule on a place field: one choice for is / is not, several for is one of. */
function PlaceValuePicker({ rule, choices, onChange }: { rule: ShowRule; choices: Choice[]; onChange: (r: ShowRule) => void }) {
  const groups = [...new Set(choices.map((c) => c.group))];
  if (rule.op === 'in') {
    const picked = (Array.isArray(rule.value) ? rule.value : []).map(String);
    const flip = (v: string) => onChange({ ...rule, value: picked.includes(v) ? picked.filter((x) => x !== v) : [...picked, v] });
    return (
      <div className={cx('col-span-2 max-h-48 overflow-y-auto rounded-lg border bg-surface p-2', picked.length ? 'border-line' : 'border-[var(--tt-danger)]')}>
        {groups.map((g) => (
          <div key={g} className="mb-1.5 last:mb-0">
            <p className="px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{g}</p>
            {choices.filter((c) => c.group === g).map((c) => (
              <label key={c.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs text-fg hover:bg-bg-subtle">
                <input type="checkbox" className="h-3.5 w-3.5 accent-black" checked={picked.includes(c.value)} onChange={() => flip(c.value)} />{c.label}
              </label>
            ))}
          </div>
        ))}
        {!picked.length && <p className="px-1 pt-1 text-[11px] font-medium text-[var(--tt-danger)]">Pick at least one</p>}
      </div>
    );
  }
  const cur = String(rule.value ?? '');
  return (
    <select aria-label="Value" className={inputCls(!cur)} value={cur} onChange={(e) => onChange({ ...rule, value: e.target.value })}>
      <option value="">Choose…</option>
      {groups.map((g) => <optgroup key={g} label={g}>{choices.filter((c) => c.group === g).map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</optgroup>)}
      {cur && !choices.some((c) => c.value === cur) && <option value={cur}>{cur}</option>}
    </select>
  );
}

function RuleRow({ rule, above, places, onChange, onRemove }: { rule: ShowRule; above: FieldDef[]; places: PlaceOptions | null; onChange: (r: ShowRule) => void; onRemove: () => void }) {
  const cond = above.find((a) => a.key === rule.field);
  const numeric = cond && ['number', 'currency', 'rating', 'calculated'].includes(cond.type);
  const isPlace = cond?.type === 'place';
  // A place rule's value is a list for "is one of" and one choice otherwise.
  const setOp = (op: ShowRule['op']) => {
    if (!isPlace) { onChange({ ...rule, op }); return; }
    const list = Array.isArray(rule.value) ? rule.value : rule.value ? [rule.value] : [];
    onChange({ ...rule, op, value: op === 'in' ? list : Array.isArray(rule.value) ? (rule.value[0] ?? '') : rule.value });
  };
  // A new field keeps the condition when it fits (no "is one of" off a place, no "is above" on a place).
  const pickField = (key: string) => {
    const next = above.find((a) => a.key === key);
    const ok = next?.type === 'place' ? PLACE_OPS.some((o) => o.value === rule.op) : rule.op !== 'in';
    onChange({ field: key, op: ok ? rule.op : 'eq', value: ok && rule.op === 'in' ? [] : '' });
  };
  return (
    <div className="space-y-1.5 rounded-md border border-line bg-bg-subtle/40 p-2">
      <div className="flex items-center gap-1.5">
        <select aria-label="Field" className={inputCls()} value={rule.field} onChange={(e) => pickField(e.target.value)}>
          {above.map((a) => <option key={a.key} value={a.key}>{a.label || a.key}</option>)}
        </select>
        <button type="button" aria-label="Remove condition" onClick={onRemove} className="shrink-0 p-1 text-fg-muted hover:text-[var(--tt-danger)]"><Trash2 className="h-4 w-4" /></button>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <select aria-label="Condition" className={inputCls()} value={rule.op} onChange={(e) => setOp(e.target.value as ShowRule['op'])}>
          {isPlace
            ? PLACE_OPS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)
            : OPS.filter((o) => numeric || !['gt', 'lt'].includes(o.value)).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
        {!NO_VALUE_OPS.includes(rule.op) && (
          isPlace
            ? <PlaceValuePicker rule={rule} choices={placeChoices(cond, places)} onChange={onChange} />
            : cond?.options?.length
            ? <select aria-label="Value" className={inputCls()} value={String(rule.value ?? '')} onChange={(e) => onChange({ ...rule, value: e.target.value })}>
                <option value="">Choose…</option>
                {cond.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            : cond?.type === 'yes_no'
              ? <select aria-label="Value" className={inputCls()} value={yes(rule.value) ? 'true' : 'false'} onChange={(e) => onChange({ ...rule, value: e.target.value === 'true' })}>
                  <option value="true">Yes</option><option value="false">No</option>
                </select>
              : <input aria-label="Value" className={inputCls()} type={numeric ? 'number' : cond?.type === 'date' ? 'date' : 'text'} value={String(rule.value ?? '')}
                  onChange={(e) => onChange({ ...rule, value: e.target.value })} />
        )}
      </div>
    </div>
  );
}

/**
 * The same editor serves "Required only when…" and a subform's "Only entries where…": pass `title`, `summary`
 * (the start of the sentence under the rules) and `emptyHint` (shown when there is no field to use).
 */
export function Conditions({ value, above, isSection, onChange, title, summary = 'Shown only when', emptyHint }: {
  value?: ShowWhen; above: FieldDef[]; isSection: boolean; onChange: (w: ShowWhen | undefined) => void;
  title?: string; summary?: string; emptyHint?: string;
}) {
  const rules = showRules(value);
  const match = showMatch(value);
  const places = usePlaceOptions(rules.length > 0 && above.some((a) => a.type === 'place'));
  const save = (next: ShowRule[], m: 'all' | 'any' = match) => onChange(!next.length ? undefined : next.length === 1 ? next[0] : { match: m, rules: next });
  const fresh = (): ShowRule => ({ field: above[0].key, op: 'eq', value: '' });
  return (
    <div className="space-y-2 rounded-lg border border-line p-3">
      <Checkbox checked={rules.length > 0} onChange={(v) => save(v && above.length ? [fresh()] : [])}
        label={title || (isSection ? 'Show this section only when…' : 'Show only when…')}
        hint={!above.length ? emptyHint || 'Add a field above this one first' : !title && isSection ? 'A hidden section hides every field under it, up to the next section' : undefined} />
      {rules.length > 0 && (
        <div className="space-y-2">
          {rules.length > 1 && (
            <select aria-label="Match" className={inputCls()} value={match} onChange={(e) => save(rules, e.target.value as 'all' | 'any')}>
              <option value="all">All of these are true</option>
              <option value="any">Any one of these is true</option>
            </select>
          )}
          {rules.map((r, i) => (
            <RuleRow key={i} rule={r} above={above} places={places}
              onChange={(next) => save(rules.map((x, j) => (j === i ? next : x)))}
              onRemove={() => save(rules.filter((_, j) => j !== i))} />
          ))}
          <Btn icon={<Plus className="h-4 w-4" />} disabled={rules.length >= MAX_RULES} onClick={() => save([...rules, fresh()])}>Add another condition</Btn>
          <p className="whitespace-pre-wrap break-words rounded-md bg-bg-subtle px-2.5 py-2 text-[11px] text-fg-muted">{summary} {sentence(rules, match, above, places)}</p>
        </div>
      )}
    </div>
  );
}
