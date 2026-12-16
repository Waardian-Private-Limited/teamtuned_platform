'use client';

import React from 'react';
import { Wand2, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Btn, Card, IconBtn } from '@/features/performance/components/ui';
import { levelsFromCounts } from '../api/siteLayout.api';
import type { DraftLocation } from './LocationsEditor';

type Naming = 'letters' | 'numbers';
type Counts = { towers: string; basements: string; plinths: string; slabs: string; terraces: string; pours: string };

const MAX = { towers: 40, levels: 200, pours: 30 };
const LIMITS: Record<keyof Counts, number> = { towers: MAX.towers, basements: 20, plinths: 5, slabs: MAX.levels, terraces: 5, pours: MAX.pours };
const LABEL: Record<keyof Counts, string> = {
  towers: 'Towers', basements: 'Basements', plinths: 'Plinths', slabs: 'Slabs per tower', terraces: 'Terraces', pours: 'Pours per slab',
};

/** A, B, … Z, AA, AB, … */
const letters = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letters(Math.floor(i / 26) - 1) + letters(i % 26));
const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

const box = (error?: string) => cx(
  'mt-0.5 block h-9 w-full rounded-lg border bg-surface px-2 text-sm text-fg outline-none focus:ring-1',
  error ? 'border-[var(--tt-danger)] focus:ring-[var(--tt-danger)]' : 'border-line focus:border-[var(--tt-primary)] focus:ring-[var(--tt-primary)]',
);

/**
 * One-time site setup from counts: how many towers, their basements, plinths, slabs and terraces, pours per slab, and
 * the other areas by name. Fills the layout editor (nothing is saved until "Save layout"); towers and areas whose name
 * is already in the layout are left out. Each tower can be changed afterwards (a tower with fewer slabs, its dates).
 */
export function QuickSetup({ existing, onAdd, onClose }: { existing: DraftLocation[]; onAdd: (add: DraftLocation[]) => void; onClose?: () => void }) {
  const [c, setC] = React.useState<Counts>({ towers: '1', basements: '0', plinths: '1', slabs: '10', terraces: '1', pours: '0' });
  const [naming, setNaming] = React.useState<Naming>('letters');
  const [prefix, setPrefix] = React.useState('Tower');
  const [areas, setAreas] = React.useState('');
  const [errors, setErrors] = React.useState<Partial<Record<keyof Counts | 'prefix' | 'areas', string>>>({});
  const [busy, setBusy] = React.useState(false);

  const n = (k: keyof Counts) => Number(c[k]);
  const towerName = (i: number) => `${prefix.trim()} ${naming === 'letters' ? letters(i) : i + 1}`;
  const towers = Number.isInteger(n('towers')) && n('towers') > 0 ? n('towers') : 0;
  const preview = towers ? `${towerName(0)}${towers > 1 ? ` … ${towerName(towers - 1)}` : ''}` : 'No towers';

  const check = () => {
    const e: typeof errors = {};
    (Object.keys(LIMITS) as (keyof Counts)[]).forEach((k) => {
      const v = n(k);
      if (c[k].trim() === '' || !Number.isInteger(v) || v < 0 || v > LIMITS[k]) e[k] = `0 to ${LIMITS[k]}`;
    });
    if (towers && !prefix.trim()) e.prefix = 'Give the towers a name';
    if (!towers && !split(areas).length) e.towers = 'Add at least one tower or area';
    if (!e.towers && towers && n('basements') + n('plinths') + n('slabs') + n('terraces') === 0) e.slabs = 'A tower needs at least one level';
    return e;
  };

  const add = async () => {
    const e = check();
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const levels = towers ? (await levelsFromCounts({ basements: n('basements'), plinths: n('plinths'), slabs: n('slabs'), terraces: n('terraces') })).levels : [];
      const zones = Array.from({ length: n('pours') }, (_, i) => `Pour ${i + 1}`);
      const taken = new Set(existing.map((l) => l.name.trim().toLowerCase()));
      const made: DraftLocation[] = [
        ...Array.from({ length: towers }, (_, i) => ({ name: towerName(i), kind: 'tower' as const, levels, zones })),
        ...split(areas).map((name) => ({ name, kind: 'area' as const, levels: [] as string[], zones: [] as string[] })),
      ].filter((l) => !taken.has(l.name.toLowerCase()) && (taken.add(l.name.toLowerCase()), true))
        .map((l) => ({ id: '', ...l, start_on: null, end_on: null, levelsText: l.levels.join(', '), zonesText: l.zones.join(', '), levelZonesText: {} }));
      if (!made.length) { setErrors({ towers: 'All of these are already in the layout' }); return; }
      onAdd(made);
      showSuccess(`${made.length} location${made.length === 1 ? '' : 's'} added. Check them, then save the layout.`);
    } catch (err) { showError(messageOf(err)); } finally { setBusy(false); }
  };

  const num = (k: keyof Counts) => (
    <label key={k} className="text-[11px] font-semibold text-fg-muted">
      {LABEL[k]}
      <input type="number" inputMode="numeric" min={0} max={LIMITS[k]} step={1} value={c[k]} aria-label={LABEL[k]} aria-invalid={Boolean(errors[k])}
        onChange={(ev) => { setC({ ...c, [k]: ev.target.value }); setErrors((x) => ({ ...x, [k]: undefined })); }} className={cx(box(errors[k]), 'text-right tabular-nums')} />
      {errors[k] && <span className="mt-1 block text-[11px] font-medium text-[var(--tt-danger)]">{errors[k]}</span>}
    </label>
  );

  return (
    <Card title="Quick setup" note="answer a few counts once; the towers, slabs and areas are filled in for you"
      right={onClose ? <IconBtn label="Close quick setup" onClick={onClose}><X className="h-4 w-4" /></IconBtn> : undefined}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {num('towers')}{num('basements')}{num('plinths')}{num('slabs')}{num('terraces')}{num('pours')}
        </div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_auto_1fr] sm:items-end">
          <label className="text-[11px] font-semibold text-fg-muted">
            Tower name
            <input value={prefix} maxLength={40} aria-label="Tower name" aria-invalid={Boolean(errors.prefix)}
              onChange={(ev) => { setPrefix(ev.target.value); setErrors((x) => ({ ...x, prefix: undefined })); }} className={box(errors.prefix)} />
            {errors.prefix && <span className="mt-1 block text-[11px] font-medium text-[var(--tt-danger)]">{errors.prefix}</span>}
          </label>
          <SegmentedControl<Naming> fitText value={naming} onChange={setNaming} options={[{ value: 'letters', label: 'A, B, C' }, { value: 'numbers', label: '1, 2, 3' }]} />
          <p className="text-[11px] text-fg-muted sm:pb-2.5">{preview}</p>
        </div>
        <label className="block text-[11px] font-semibold text-fg-muted">
          Other areas
          <input value={areas} maxLength={600} aria-label="Other areas" placeholder="Clubhouse, Podium, Parking, STP, Site office"
            onChange={(ev) => { setAreas(ev.target.value); setErrors((x) => ({ ...x, towers: undefined })); }} className={box()} />
          <span className="mt-0.5 block font-normal">Comma separated. Add their levels or sub-areas below if they have any.</span>
        </label>
        <div className="flex justify-end">
          <Btn icon={Wand2} loading={busy} onClick={add}>Add to layout</Btn>
        </div>
      </div>
    </Card>
  );
}
