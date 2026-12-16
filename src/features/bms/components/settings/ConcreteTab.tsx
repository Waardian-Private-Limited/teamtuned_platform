'use client';

import React from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card } from '@/features/performance/components/ui';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/concrete.api';
import type { ConcreteSettings } from '../../api/concrete.api';
import { CUBE_SIZES, METHOD_LABEL } from '../../constants/concrete.constants';
import { dropErrors, otherErrors, PickOne, SwitchRow } from '../ui';

/** The settings as the form holds them: numbers as typed. */
interface Draft {
  grades: { name: string; fck: string }[];
  slumpMin: string; slumpMax: string; maxBatch: string;
  size: number; perSet: string; ages: { age: string; pct: string }[]; tolerance: string;
  curingDays: string;
  siteMix: boolean;
  deshuttering: { element: string; days: string }[];
}

const s = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const toDraft = (c: ConcreteSettings): Draft => ({
  grades: c.grades.map((g) => ({ name: g.name, fck: s(g.fck) })),
  slumpMin: s(c.slump.min), slumpMax: s(c.slump.max), maxBatch: s(c.max_batch_minutes),
  size: c.cube.size_mm, perSet: s(c.cube.per_set), ages: c.cube.ages.map((a) => ({ age: s(a.age), pct: s(a.pct) })), tolerance: s(c.cube.tolerance),
  curingDays: s(c.curing_days),
  siteMix: c.site_mix !== false,
  deshuttering: c.deshuttering.map((d) => ({ element: d.element, days: s(d.days) })),
});
const n = (v: string) => Number(v);
const toBody = (d: Draft, methods: ConcreteSettings['methods']): ConcreteSettings => ({
  grades: d.grades.map((g) => ({ name: g.name.trim(), fck: n(g.fck) })),
  slump: { min: n(d.slumpMin), max: n(d.slumpMax) },
  max_batch_minutes: n(d.maxBatch),
  cube: { size_mm: d.size, per_set: n(d.perSet), ages: d.ages.map((a) => ({ age: n(a.age), pct: n(a.pct) })), tolerance: n(d.tolerance) },
  curing_days: n(d.curingDays),
  site_mix: d.siteMix,
  methods,
  deshuttering: d.deshuttering.map((x) => ({ element: x.element.trim(), days: n(x.days) })),
});

const bad = (v: string) => v.trim() === '' || !Number.isFinite(Number(v)) || Number(v) < 0;
function check(d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!d.grades.length) e.grades = 'Add at least one grade';
  d.grades.forEach((g, i) => {
    if (!g.name.trim()) e[`grades.${i}.name`] = 'Write the grade, like M25';
    if (bad(g.fck) || Number(g.fck) <= 0) e[`grades.${i}.fck`] = 'Strength in N/mm²';
  });
  if (bad(d.slumpMin)) e['slump.min'] = 'Lowest slump in mm';
  if (bad(d.slumpMax)) e['slump.max'] = 'Highest slump in mm';
  else if (!e['slump.min'] && Number(d.slumpMax) < Number(d.slumpMin)) e['slump.max'] = 'Must be at least the lowest';
  if (bad(d.maxBatch) || Number(d.maxBatch) <= 0) e.max_batch_minutes = 'Minutes, like 90';
  if (bad(d.perSet) || Number(d.perSet) < 1) e['cube.per_set'] = 'Cubes in a set, like 3';
  if (!d.ages.length) e['cube.ages'] = 'Add at least one test age';
  d.ages.forEach((a, i) => {
    if (bad(a.age) || Number(a.age) < 1) e[`cube.ages.${i}.age`] = 'Days';
    if (bad(a.pct) || Number(a.pct) <= 0) e[`cube.ages.${i}.pct`] = '% of grade';
  });
  if (bad(d.tolerance)) e['cube.tolerance'] = 'N/mm², like 3';
  if (bad(d.curingDays) || Number(d.curingDays) < 1) e.curing_days = 'Days, like 7';
  d.deshuttering.forEach((x, i) => {
    if (!x.element.trim()) e[`deshuttering.${i}.element`] = 'Write the element';
    if (bad(x.days)) e[`deshuttering.${i}.days`] = 'Days';
  });
  return e;
}

const iconBtn = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg';
const numCls = (err?: string) => cx(inputCls(err), 'sm:max-w-[9rem]');

/**
 * Concrete settings: grades, slump range, batching-to-arrival limit, cube tests (size, cubes per set, test ages with the
 * share of grade strength, 28-day tolerance), curing days and the de-shuttering reference table. Everyone in BMS
 * settings sees them; only BMS setup changes them.
 */
export function ConcreteTab() {
  const data = useAsync(() => api.settings(), []);
  const [d, setD] = React.useState<Draft | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (data.data) setD(toDraft(data.data.settings)); }, [data.data]);
  const canSetup = Boolean(data.data?.can.setup);
  const ro = !canSetup;

  if (data.error) return <p className="text-sm text-[var(--tt-danger)]">{data.error} <button type="button" onClick={() => void data.refetch()} className="underline">Retry</button></p>;
  if (!d || !data.data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={3} /></div>;
  const defaults = data.data.defaults;

  const patch = (p: Partial<Draft>, ...keys: string[]) => { setD({ ...d, ...p }); if (keys.length) setErrors((e) => dropErrors(e, ...keys)); };
  const row = <K extends 'grades' | 'ages' | 'deshuttering'>(k: K, i: number, p: Partial<Draft[K][number]>, errKey: string) =>
    patch({ [k]: d[k].map((x, j) => (j === i ? { ...x, ...p } : x)) } as Partial<Draft>, errKey);
  const remove = (k: 'grades' | 'ages' | 'deshuttering', i: number) => { setD({ ...d, [k]: d[k].filter((_, j) => j !== i) }); setErrors({}); };

  async function save() {
    setGeneral('');
    const e = check(d!);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const out = await api.saveSettings(toBody(d!, data.data!.settings.methods));
      data.setData(out);
      showSuccess('Concrete settings saved');
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }

  const ageKey = (i: number) => `cube.ages.${i}`;
  const shown = (k: string) => /^(grades|slump|max_batch_minutes|cube|curing_days|deshuttering)(\.|$)/.test(k);
  const rest = general || otherErrors(errors, shown);
  const dflt = (v: number | string) => <span className="text-fg-muted">Standard: {v}</span>;

  return (
    <div className="flex flex-col gap-3">
      {canSetup && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" icon={RotateCcw} onClick={() => { setD(toDraft(defaults)); setErrors({}); }}>Reset to standard</Btn>
          <Btn icon={Save} loading={busy} onClick={() => void save()}>Save</Btn>
        </div>
      )}

      <Card title="Grades" note="Concrete grades used on site, with their strength">
        {errors.grades && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors.grades}</p>}
        <ul className="space-y-2">
          {d.grades.map((g, i) => (
            <li key={i} className="flex items-start gap-2">
              <Field label={i === 0 ? 'Grade' : ''} error={errors[`grades.${i}.name`]} className="flex-1 sm:max-w-[12rem]">
                <input value={g.name} maxLength={20} disabled={ro} placeholder="M25" aria-label={`Grade ${i + 1} name`} onChange={(e) => row('grades', i, { name: e.target.value }, `grades.${i}.name`)} className={inputCls(errors[`grades.${i}.name`])} />
              </Field>
              <Field label={i === 0 ? 'Strength N/mm²' : ''} error={errors[`grades.${i}.fck`]} className="flex-1 sm:max-w-[10rem]">
                <input type="number" min={1} step="any" value={g.fck} disabled={ro} aria-label={`Grade ${i + 1} strength`} onChange={(e) => row('grades', i, { fck: e.target.value }, `grades.${i}.fck`)} className={inputCls(errors[`grades.${i}.fck`])} />
              </Field>
              {!ro && <button type="button" aria-label={`Remove grade ${g.name || i + 1}`} onClick={() => remove('grades', i)} className={cx(iconBtn, i === 0 ? 'mt-6' : 'mt-1.5')}><Trash2 className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
        {!ro && <Btn variant="secondary" icon={Plus} onClick={() => patch({ grades: [...d.grades, { name: '', fck: '' }] }, 'grades')}>Add grade</Btn>}
      </Card>

      <Card title="Trucks" note="Checked on every truck; outside the range shows a warning">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Slump lowest (mm)" error={errors['slump.min']} hint={dflt(defaults.slump.min)}>
            <input type="number" min={0} value={d.slumpMin} disabled={ro} aria-label="Slump lowest" onChange={(e) => patch({ slumpMin: e.target.value }, 'slump.min')} className={numCls(errors['slump.min'])} />
          </Field>
          <Field label="Slump highest (mm)" error={errors['slump.max']} hint={dflt(defaults.slump.max)}>
            <input type="number" min={0} value={d.slumpMax} disabled={ro} aria-label="Slump highest" onChange={(e) => patch({ slumpMax: e.target.value }, 'slump.max')} className={numCls(errors['slump.max'])} />
          </Field>
          <Field label="Most minutes from batching to arrival" error={errors.max_batch_minutes} hint={dflt(defaults.max_batch_minutes)}>
            <input type="number" min={1} value={d.maxBatch} disabled={ro} aria-label="Most minutes from batching to arrival" onChange={(e) => patch({ maxBatch: e.target.value }, 'max_batch_minutes')} className={numCls(errors.max_batch_minutes)} />
          </Field>
        </div>
      </Card>

      <Card title="Cube tests" note="Pass: average at least the % of grade strength at that age">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Cube size" error={errors['cube.size_mm']} hint={dflt(`${defaults.cube.size_mm} mm`)}>
            <PickOne<number> label="Cube size" value={d.size} disabled={ro} error={errors['cube.size_mm']} options={CUBE_SIZES.map((v) => ({ value: v, label: `${v} mm` }))} onChange={(size) => patch({ size }, 'cube.size_mm')} />
          </Field>
          <Field label="Cubes in a set" error={errors['cube.per_set']} hint={dflt(defaults.cube.per_set)}>
            <input type="number" min={1} max={12} value={d.perSet} disabled={ro} aria-label="Cubes in a set" onChange={(e) => patch({ perSet: e.target.value }, 'cube.per_set')} className={numCls(errors['cube.per_set'])} />
          </Field>
          <Field label="28-day tolerance (N/mm²)" error={errors['cube.tolerance']} hint={<>Each cube at least grade minus this. {dflt(defaults.cube.tolerance)}</>}>
            <input type="number" min={0} step="any" value={d.tolerance} disabled={ro} aria-label="28-day tolerance" onChange={(e) => patch({ tolerance: e.target.value }, 'cube.tolerance')} className={numCls(errors['cube.tolerance'])} />
          </Field>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg sm:text-[13px]">Test ages</p>
          {errors['cube.ages'] && <p role="alert" className="mb-1.5 text-xs font-medium text-[var(--tt-danger)]">{errors['cube.ages']}</p>}
          <ul className="space-y-2">
            {d.ages.map((a, i) => (
              <li key={i} className="flex items-start gap-2">
                <Field label={i === 0 ? 'Age (days)' : ''} error={errors[`${ageKey(i)}.age`]} className="flex-1 sm:max-w-[9rem]">
                  <input type="number" min={1} value={a.age} disabled={ro} aria-label={`Test age ${i + 1} days`} onChange={(e) => row('ages', i, { age: e.target.value }, `${ageKey(i)}.age`)} className={inputCls(errors[`${ageKey(i)}.age`])} />
                </Field>
                <Field label={i === 0 ? '% of grade strength' : ''} error={errors[`${ageKey(i)}.pct`]} className="flex-1 sm:max-w-[11rem]">
                  <input type="number" min={1} max={150} step="any" value={a.pct} disabled={ro} aria-label={`Test age ${i + 1} percent`} onChange={(e) => row('ages', i, { pct: e.target.value }, `${ageKey(i)}.pct`)} className={inputCls(errors[`${ageKey(i)}.pct`])} />
                </Field>
                {!ro && <button type="button" aria-label={`Remove test age ${a.age || i + 1}`} onClick={() => remove('ages', i)} className={cx(iconBtn, i === 0 ? 'mt-6' : 'mt-1.5')}><Trash2 className="h-4 w-4" /></button>}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-[11px] text-fg-muted">Standard: {defaults.cube.ages.map((a) => `${a.age} days ${a.pct}%`).join(', ')}</p>
          {!ro && <Btn variant="secondary" icon={Plus} className="mt-2" onClick={() => patch({ ages: [...d.ages, { age: '', pct: '' }] }, 'cube.ages')}>Add test age</Btn>}
        </div>
      </Card>

      <Card title="Concrete source">
        <SwitchRow label="Site-mixed concrete allowed" hint="On: a pour can be made without an RMC supplier (mixed on site), and its cubes need no truck. Off: every pour is RMC, so the supplier is needed and cubes come from a truck."
          checked={d.siteMix} disabled={ro} onChange={(siteMix) => patch({ siteMix }, 'site_mix')} />
      </Card>

      <Card title="Curing" note={`Methods: ${Object.values(METHOD_LABEL).join(', ')}`}>
        <Field label="Curing days" error={errors.curing_days} hint={dflt(defaults.curing_days)}>
          <input type="number" min={1} max={60} value={d.curingDays} disabled={ro} aria-label="Curing days" onChange={(e) => patch({ curingDays: e.target.value }, 'curing_days')} className={numCls(errors.curing_days)} />
        </Field>
      </Card>

      <Card title="De-shuttering" note="Reference for the de-shuttering inspector (IS 456 clause 11.3)">
        <ul className="space-y-2">
          {d.deshuttering.map((x, i) => (
            <li key={i} className="flex items-start gap-2">
              <Field label={i === 0 ? 'Element' : ''} error={errors[`deshuttering.${i}.element`]} className="flex-1">
                <input value={x.element} maxLength={120} disabled={ro} aria-label={`De-shuttering ${i + 1} element`} onChange={(e) => row('deshuttering', i, { element: e.target.value }, `deshuttering.${i}.element`)} className={inputCls(errors[`deshuttering.${i}.element`])} />
              </Field>
              <Field label={i === 0 ? 'Days' : ''} error={errors[`deshuttering.${i}.days`]} className="w-24 shrink-0">
                <input type="number" min={0} value={x.days} disabled={ro} aria-label={`De-shuttering ${i + 1} days`} onChange={(e) => row('deshuttering', i, { days: e.target.value }, `deshuttering.${i}.days`)} className={inputCls(errors[`deshuttering.${i}.days`])} />
              </Field>
              {!ro && <button type="button" aria-label={`Remove ${x.element || `row ${i + 1}`}`} onClick={() => remove('deshuttering', i)} className={cx(iconBtn, i === 0 ? 'mt-6' : 'mt-1.5')}><Trash2 className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
        {!d.deshuttering.length && <p className="text-xs text-fg-muted">No rows.</p>}
        {!ro && <Btn variant="secondary" icon={Plus} onClick={() => patch({ deshuttering: [...d.deshuttering, { element: '', days: '' }] })}>Add row</Btn>}
      </Card>
    </div>
  );
}
