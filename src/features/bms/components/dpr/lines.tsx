'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import type { DprLine, DprPicks } from '../../api/dpr.api';
import { PickOne } from '../ui';
import { Select } from './parts';

// A work line as the form holds it, and the row that picks it: tower → level → pour (optional), then the work (a
// workflow stage, a BOQ item or other work from the list), then quantity and unit (fixed for a BOQ item).

export type WorkKind = 'stage' | 'boq' | 'activity';

export interface LineDraft {
  key: string;
  location_id: string | null;
  level: string | null;
  zone: string | null;
  kind: WorkKind;
  stage_id: number | null;
  boq_item_id: number | null;
  activity: string | null;
  quantity: string;
  unit: string | null;
  note: string;
}

let seq = 0;
export const lineKey = () => `l${(seq += 1)}`;

export const kindsOf = (picks: DprPicks, activities: string[]): WorkKind[] => [
  ...(picks.stages.length ? ['stage' as const] : []), ...(picks.boq.length ? ['boq' as const] : []), ...(activities.length ? ['activity' as const] : []),
];

export function emptyLine(picks: DprPicks, activities: string[]): LineDraft {
  return {
    key: lineKey(), location_id: picks.places.length === 1 ? picks.places[0].id : null, level: null, zone: null, kind: kindsOf(picks, activities)[0] || 'activity',
    stage_id: null, boq_item_id: null, activity: null, quantity: '', unit: null, note: '',
  };
}

export function toDraftLine(l: DprLine): LineDraft {
  return {
    key: lineKey(), location_id: l.location_id || null, level: l.level || null, zone: l.zone || null,
    kind: l.boq_item_id ? 'boq' : l.stage_id ? 'stage' : 'activity',
    stage_id: l.stage_id || null, boq_item_id: l.boq_item_id || null, activity: l.boq_item_id || l.stage_id ? null : l.activity || null,
    quantity: l.quantity === null || l.quantity === undefined ? '' : String(l.quantity), unit: l.boq_item_id ? null : l.unit || null, note: l.note || '',
  };
}

export function toLine(d: LineDraft): DprLine {
  const q = d.quantity.trim();
  return {
    location_id: d.location_id, level: d.level || null, zone: d.zone || null,
    stage_id: d.kind === 'stage' ? d.stage_id : null,
    boq_item_id: d.kind === 'boq' ? d.boq_item_id : null,
    activity: d.kind === 'activity' ? d.activity : null,
    quantity: q === '' ? null : Number(q),
    unit: d.kind === 'boq' ? null : d.unit,
    note: d.note.trim() || null,
  };
}

/** Quick checks before the server: the place, the work, a number. Keys like `work_done.0.quantity`. */
export function checkLines(prefix: string, lines: LineDraft[], { needQty }: { needQty: boolean }): Record<string, string> {
  const e: Record<string, string> = {};
  lines.forEach((l, i) => {
    const at = (f: string) => `${prefix}.${i}.${f}`;
    if (!l.location_id) e[at('location_id')] = 'Pick the tower or area';
    if (l.kind === 'stage' && !l.stage_id) e[at('stage_id')] = 'Pick the work';
    if (l.kind === 'boq' && !l.boq_item_id) e[at('boq_item_id')] = 'Pick the BOQ item';
    if (l.kind === 'activity' && !l.activity) e[at('activity')] = 'Pick the work';
    const q = l.quantity.trim();
    if (q !== '' && (!Number.isFinite(Number(q)) || Number(q) < 0)) e[at('quantity')] = 'A number';
    if (needQty && l.kind === 'boq' && q === '') e[at('quantity')] = 'How much';
    if (needQty && q !== '' && l.kind !== 'boq' && !l.unit) e[at('unit')] = 'Pick the unit';
  });
  return e;
}

const KIND_LABEL: Record<WorkKind, string> = { stage: 'Stage', boq: 'BOQ item', activity: 'Other work' };
const iconBtn = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg disabled:opacity-40';

/** Keeps a value that is no longer in the list, so an older line still shows what it had. */
const withCurrent = (list: string[], v: string | null) => (v && !list.includes(v) ? [v, ...list] : list);

/**
 * One work line. `errors` carry the server's keys; `at(field)` makes `<prefix>.<i>.<field>`. `qty`: show quantity and
 * unit. `zone`: offer the pour. `levelLabel`: the empty level choice ("Whole tower" for a target).
 */
export function LineRow({ line, picks, activities, units, onChange, onRemove, errors, at, qty = true, zone = true, note = true, disabled, n }: {
  line: LineDraft; picks: DprPicks; activities: string[]; units: string[]; onChange: (p: Partial<LineDraft>) => void; onRemove: () => void;
  errors: Record<string, string>; at: (f: string) => string; qty?: boolean; zone?: boolean; note?: boolean; disabled?: boolean; n: number;
}) {
  const e = (f: string) => errors[at(f)];
  const place = picks.places.find((p) => p.id === line.location_id) || null;
  const level = place?.levels.find((lv) => lv.name === line.level) || null;
  const kinds = kindsOf(picks, activities);
  const boq = line.kind === 'boq' ? picks.boq.find((b) => b.id === line.boq_item_id) || null : null;
  const workErr = e('stage_id') || e('boq_item_id') || e('activity');

  return (
    <li className="space-y-3 rounded-lg border border-line p-3">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-3">
          <Field label="Tower or area" error={e('location_id')}>
            <Select<string> label={`Line ${n} tower`} value={line.location_id} disabled={disabled} error={e('location_id')} placeholder="Pick the tower"
              options={picks.places.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => onChange({ location_id: v, level: null, zone: null })} />
          </Field>
          <Field label="Level" error={e('level')}>
            <Select<string> label={`Line ${n} level`} value={line.level} disabled={disabled || !place?.levels.length} error={e('level')} allowEmpty placeholder="Any level"
              options={(place?.levels || []).map((lv) => ({ value: lv.name, label: lv.name }))} onChange={(v) => onChange({ level: v, zone: null })} />
          </Field>
          {zone && (
            <Field label="Pour" error={e('zone')}>
              <Select<string> label={`Line ${n} pour`} value={line.zone} disabled={disabled || !level?.zones.length} error={e('zone')} allowEmpty placeholder={level?.zones.length ? 'Whole level' : 'No pours'}
                options={(level?.zones || []).map((z) => ({ value: z, label: z }))} onChange={(v) => onChange({ zone: v })} />
            </Field>
          )}
        </div>
        {!disabled && <button type="button" aria-label={`Remove line ${n}`} onClick={onRemove} className={cx(iconBtn, 'mt-6')}><Trash2 className="h-4 w-4" /></button>}
      </div>

      <div className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
        {kinds.length > 1 && (
          <Field label="Work from">
            <PickOne<WorkKind> label={`Line ${n} work from`} value={line.kind} disabled={disabled} options={kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))}
              onChange={(k) => onChange({ kind: k, stage_id: null, boq_item_id: null, activity: null, unit: k === 'boq' ? null : line.unit })} />
          </Field>
        )}
        <Field label="Work" error={workErr}>
          {line.kind === 'stage' ? (
            <Select<number> label={`Line ${n} stage`} value={line.stage_id} disabled={disabled} error={workErr} placeholder="Pick the stage"
              options={picks.stages.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => onChange({ stage_id: v })} />
          ) : line.kind === 'boq' ? (
            <Select<number> label={`Line ${n} BOQ item`} value={line.boq_item_id} disabled={disabled} error={workErr} placeholder="Pick the BOQ item"
              options={picks.boq.map((b) => ({ value: b.id, label: `${b.code ? `${b.code} · ` : ''}${b.description} (${b.unit})` }))} onChange={(v) => onChange({ boq_item_id: v })} />
          ) : (
            <Select<string> label={`Line ${n} work`} value={line.activity} disabled={disabled} error={workErr} placeholder="Pick the work"
              options={withCurrent(activities, line.activity).map((a) => ({ value: a, label: a }))} onChange={(v) => onChange({ activity: v })} />
          )}
        </Field>
      </div>

      {(qty || note) && (
        <div className={cx('grid gap-3', qty && note ? 'sm:grid-cols-[9rem_9rem_minmax(0,1fr)]' : qty ? 'sm:grid-cols-[9rem_9rem]' : '')}>
          {qty && (
            <>
              <Field label="Quantity" error={e('quantity')}>
                <input type="number" inputMode="decimal" min={0} step="any" value={line.quantity} disabled={disabled} aria-label={`Line ${n} quantity`} aria-invalid={Boolean(e('quantity'))}
                  onChange={(x) => onChange({ quantity: x.target.value })} className={inputCls(e('quantity'))} />
              </Field>
              <Field label="Unit" error={e('unit')}>
                {line.kind === 'boq' ? (
                  <div className={cx(inputCls(e('unit')), 'flex items-center bg-bg-subtle text-fg-muted')} aria-label={`Line ${n} unit`}>{boq?.unit || '—'}</div>
                ) : (
                  <Select<string> label={`Line ${n} unit`} value={line.unit} disabled={disabled} error={e('unit')} allowEmpty placeholder="Unit"
                    options={withCurrent(units, line.unit).map((u) => ({ value: u, label: u }))} onChange={(v) => onChange({ unit: v })} />
                )}
              </Field>
            </>
          )}
          {note && (
            <Field label="Note" error={e('note')}>
              <input value={line.note} maxLength={300} disabled={disabled} placeholder="Optional" aria-label={`Line ${n} note`} aria-invalid={Boolean(e('note'))}
                onChange={(x) => onChange({ note: x.target.value })} className={inputCls(e('note'))} />
            </Field>
          )}
        </div>
      )}
    </li>
  );
}
