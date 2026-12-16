'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Field } from '@/features/quality-safety/components/parts';
import * as api from '../../api/commercial.api';
import type { EstimatePlace, Estimates } from '../../api/commercial.api';
import { numOrNull, qtyText } from '../../constants/commercial.constants';
import { StepDrawer } from '../pours/parts';
import { Chips, dropErrors, otherErrors, PickOne } from '../ui';
import { NumInput } from './parts';

const q3 = (v: number) => Math.round(v * 1000) / 1000;

/** Same split as the server: even parts, the last place takes the rounding so they add up to the total. */
function preview(total: number, towers: EstimatePlace[], byPour: boolean) {
  const places = towers.flatMap((t) => (t.levels.length ? t.levels : [null]).flatMap((lv) => {
    const zones = byPour && lv ? lv.zones : [];
    return (zones.length ? zones : [null]).map((z) => ({ tower: t.name, level: lv?.name ?? null, zone: z }));
  }));
  let left = q3(total);
  return places.map((p, i) => {
    const quantity = i === places.length - 1 ? left : q3(total / places.length);
    left = q3(left - quantity);
    return { ...p, quantity };
  });
}

/**
 * Spread a total of one item over levels (or pours) of the chosen towers, evenly. Replaces that item's quantities
 * there. Shows what each level gets before saving.
 */
export function SpreadDrawer({ open, siteId, data, item, towerId, onClose, onDone }: {
  open: boolean; siteId: number; data: Estimates; item: Estimates['items'][number] | null; towerId: string | null; onClose: () => void; onDone: (d: Estimates) => void;
}) {
  const [total, setTotal] = React.useState('');
  const [towers, setTowers] = React.useState<string[]>([]);
  const [by, setBy] = React.useState<'level' | 'pour'>('level');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setTotal(''); setTowers(towerId ? [towerId] : data.places.map((p) => p.id)); setBy('level'); setErrors({}); setGeneral('');
  }, [open, towerId, data.places]);

  const chosen = data.places.filter((p) => towers.includes(p.id));
  const hasPours = chosen.some((p) => p.levels.some((l) => l.zones.length));
  const byPour = by === 'pour' && hasPours;
  const n = numOrNull(total);
  const parts = n && n > 0 && chosen.length ? preview(n, chosen, byPour) : [];
  const existing = item ? data.cells.filter((c) => c.item_id === item.id && towers.includes(c.location_id) && c.quantity !== null).length : 0;
  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));

  async function save() {
    if (!item) return;
    setGeneral('');
    const e: Record<string, string> = {};
    if (!(n !== null && n > 0)) e['spread.total'] = 'Total quantity, like 1200';
    if (!towers.length) e['spread.location_ids'] = 'Pick the towers';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const all = towers.length === data.places.length;
      const out = await api.spread(siteId, { item_id: item.id, total: n!, location_ids: all ? [] : towers, by: byPour ? 'pour' : 'level' });
      showSuccess(`${qtyText(n)} ${item.unit} spread`);
      onDone(out);
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }

  return (
    <StepDrawer open={open} title={item ? `Spread a total · ${item.code}` : 'Spread a total'} onClose={onClose} busy={busy} cta="Save"
      onSubmit={() => void save()} general={general || otherErrors(errors, (k) => ['spread.total', 'spread.location_ids'].includes(k))}>
      {item && <p className="text-sm text-fg">{item.description}</p>}
      <Field label={`Total quantity${item ? ` (${item.unit})` : ''}`} required error={errors['spread.total']}>
        <NumInput autoFocus value={total} onChange={(v) => { setTotal(v); clear('spread.total'); }} error={errors['spread.total']} label="Total quantity" placeholder="1200" suffix={item?.unit} className="h-12 sm:max-w-[14rem]" />
      </Field>
      {data.places.length > 1 && (
        <Field label="Towers" required error={errors['spread.location_ids']}>
          <Chips<string> label="Towers" value={towers} error={errors['spread.location_ids']} options={data.places.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setTowers(v); clear('spread.location_ids'); }} />
        </Field>
      )}
      {hasPours && (
        <Field label="Spread over">
          <PickOne<'level' | 'pour'> label="Spread over" value={by} options={[{ value: 'level', label: 'Each level' }, { value: 'pour', label: 'Each pour' }]} onChange={setBy} />
        </Field>
      )}
      {existing > 0 && <p className="text-xs text-fg-muted">This replaces the {existing} quantit{existing > 1 ? 'ies' : 'y'} already entered for this item at {towers.length > 1 ? 'these towers' : 'this tower'}.</p>}
      {parts.length > 0 && (
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg sm:text-[13px]">Each {byPour ? 'pour' : 'level'} gets <span className="font-normal text-fg-muted">· {parts.length} places</span></p>
          <ul className="max-h-72 divide-y divide-line/60 overflow-y-auto rounded-lg border border-line">
            {parts.map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
                <span className="min-w-0 truncate text-fg">{[chosen.length > 1 ? p.tower : null, p.level ?? 'Whole', p.zone].filter(Boolean).join(' · ')}</span>
                <span className="font-semibold tabular-nums text-fg">{qtyText(p.quantity)} {item?.unit}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </StepDrawer>
  );
}
