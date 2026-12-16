'use client';

import React from 'react';
import Link from 'next/link';
import { Check, FlaskConical, Plus, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { orgDateOf, orgToday } from '@/lib/datetime';
import { Btn } from '@/features/performance/components/ui';
import { Field, inputCls, PeoplePicker, PhotoGrid, PhotoPicker } from '@/features/quality-safety/components/parts';
import { MAX_ASSIGNEES } from '@/features/quality-safety/constants/qs.constants';
import type { QsPhoto, Ref as Person } from '@/features/quality-safety/types/qs.types';
import { shortDate, toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/concrete.api';
import { upload } from '../../api/inspections.api';
import type { ConcreteSettings, CubeSet, PourDetail } from '../../api/concrete.api';
import type { Ref } from '../../api/setup.api';
import { m3, n2 } from '../../constants/concrete.constants';
import { dropErrors, otherErrors, PickOne } from '../ui';
import { Box, StepDrawer, useRun } from './parts';

const uploadFile = (f: File) => upload(f);
const REPORT_ACCEPT = 'image/jpeg,image/png,application/pdf';

/** Target at an age: grade strength × % ÷ 100; at the last age each cube must also reach grade − tolerance. */
function targetOf(settings: ConcreteSettings | null, grade: string, age: number) {
  const fck = settings?.grades.find((g) => g.name === grade)?.fck ?? null;
  const pct = settings?.cube.ages.find((a) => a.age === age)?.pct ?? null;
  const last = settings ? Math.max(...settings.cube.ages.map((a) => a.age)) === age : false;
  return {
    fck, last,
    target: fck !== null && pct !== null ? (fck * pct) / 100 : null,
    each: fck !== null && last && settings ? fck - settings.cube.tolerance : null,
  };
}

function AddSetDrawer({ open, pour, settings, labs, onClose, onDone }: {
  open: boolean; pour: PourDetail; settings: ConcreteSettings | null; labs: Ref[]; onClose: () => void; onDone: (d: PourDetail) => void;
}) {
  const s = useRun(onDone, 'Cube set added');
  const [castOn, setCastOn] = React.useState('');
  const [truckId, setTruckId] = React.useState<number | null>(null);
  const [cubes, setCubes] = React.useState('');
  const [labId, setLabId] = React.useState<number | null>(null);
  const { reset } = s;
  React.useEffect(() => {
    if (!open) return;
    const ok = pour.trucks.filter((t) => t.status === 'accepted');
    setCastOn(orgDateOf(pour.started_at)); setTruckId(ok.length === 1 ? ok[0].id : null); setCubes(String(settings?.cube.per_set ?? 3)); setLabId(labs.length === 1 ? labs[0].id : null); reset();
  }, [open, pour.started_at, settings, labs, reset]);
  const trucks = pour.trucks.filter((t) => t.status === 'accepted');
  // RMC pour: cubes are cast from one accepted truck, so the truck is required. Site mix (no supplier): optional.
  const rmc = Boolean(pour.supplier);
  const e = s.errors;
  const submit = () => {
    const n = Number(cubes);
    const local: Record<string, string> = {};
    if (!(Number.isInteger(n) && n >= 1 && n <= 12)) local.cubes = 'Cubes in the set, like 3';
    if (rmc && !trucks.length) local.truck_id = 'Add the truck first: cubes are cast from an accepted truck';
    else if (rmc && !truckId) local.truck_id = 'Pick the truck the cubes were taken from';
    void s.run(local,
      () => api.addCubeSet(pour.id, { cast_on: castOn || null, truck_id: truckId, cubes: n, lab_party_id: labId }));
  };
  return (
    <StepDrawer open={open} title="Add cube set" onClose={onClose} busy={s.busy} cta="Add set" onSubmit={submit}
      general={s.general || otherErrors(e, (k) => ['cast_on', 'truck_id', 'cubes', 'lab_party_id'].includes(k))}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Cast on" error={e.cast_on}>
          <input type="date" value={castOn} max={orgToday()} onChange={(x) => setCastOn(x.target.value)} aria-label="Cast on" className={inputCls(e.cast_on)} />
        </Field>
        <Field label="Cubes in the set" error={e.cubes}>
          <input type="number" inputMode="numeric" min={1} max={12} value={cubes} onChange={(x) => setCubes(x.target.value)} aria-label="Cubes in the set" className={cx(inputCls(e.cubes), 'h-12 text-lg font-semibold')} />
        </Field>
      </div>
      {(rmc || trucks.length > 0) && (
        <Field label="From truck" required={rmc} error={e.truck_id} hint={!rmc ? 'Optional.' : trucks.length ? 'The truck the sample was taken from. Sent-back trucks are not listed.' : 'No accepted truck yet. Add the truck first.'}>
          {trucks.length > 0 && (
            <PickOne<number> label="From truck" value={truckId} error={e.truck_id} many={10} placeholder={rmc ? 'Pick the truck' : 'Any truck'}
              options={trucks.map((t, i) => ({ value: t.id, label: t.challan_no || t.vehicle_no || `Truck ${i + 1} (${m3(t.m3)} m³)` }))} onChange={(v) => setTruckId(rmc || v !== truckId ? v : null)} />
          )}
        </Field>
      )}
      <Field label="Lab" error={e.lab_party_id} hint={labs.length ? undefined : 'No labs at this site yet (BMS settings › Parties).'}>
        {labs.length > 0 && <PickOne<number> label="Lab" value={labId} error={e.lab_party_id} many={10} placeholder="No lab" options={labs.map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => setLabId(v === labId ? null : v)} />}
      </Field>
    </StepDrawer>
  );
}

function ResultDrawer({ set, pour, settings, onClose, onDone }: { set: CubeSet | null; pour: PourDetail; settings: ConcreteSettings | null; onClose: () => void; onDone: (d: PourDetail) => void }) {
  const s = useRun(onDone, 'Result saved');
  const [age, setAge] = React.useState<number | null>(null);
  const [testedOn, setTestedOn] = React.useState('');
  const [loads, setLoads] = React.useState<string[]>([]);
  const [report, setReport] = React.useState<QsPhoto[]>([]);
  const [assignees, setAssignees] = React.useState<Person[]>([]);
  // The server judged the test failed when the form could not tell (or thought it passed): ask who fixes the NCR.
  const [serverAsked, setServerAsked] = React.useState(false);
  const { reset, setErrors } = s;
  React.useEffect(() => {
    if (!set) return;
    const next = set.due.find((d) => d.state !== 'passed') || set.due[0];
    setAge(next?.age ?? null); setTestedOn(orgToday()); setLoads(Array.from({ length: set.cubes }, () => '')); setReport([]); setAssignees([]); setServerAsked(false); reset();
  }, [set, reset]);
  React.useEffect(() => { if (s.errors.ncr_assignees) setServerAsked(true); }, [s.errors.ncr_assignees]);
  if (!set) return null;

  const size = settings?.cube.size_mm ?? 150;
  const ages = settings?.cube.ages.map((a) => a.age) ?? set.due.map((d) => d.age);
  const t = age !== null ? targetOf(settings, pour.grade, age) : null;
  const strengths = loads.map((l) => (l.trim() === '' || !(Number(l) > 0) ? null : api.strengthOf(Number(l), size)));
  const filled = strengths.filter((x): x is number => x !== null);
  const avg = filled.length === loads.length && filled.length ? filled.reduce((a, b) => a + b, 0) / filled.length : null;
  const passes = avg !== null && t?.target !== null && t?.target !== undefined ? avg >= t.target && (t.each === null || filled.every((x) => x >= t.each!)) : null;
  const e = s.errors;
  // A failed test raises an NCR: who fixes it is asked when the form sees the fail, or when the server says so.
  const asks = passes === false || serverAsked;

  const submit = () => {
    const local: Record<string, string> = {};
    if (age === null) local.age_days = 'Pick the age';
    loads.forEach((l, i) => { if (l.trim() === '' || !(Number(l) > 0)) local[`loads.${i}`] = 'Load in kN'; });
    if (asks && !assignees.length) local.ncr_assignees = 'The test failed. Pick who fixes the NCR';
    else if (asks && assignees.length > MAX_ASSIGNEES) local.ncr_assignees = `Assign at most ${MAX_ASSIGNEES} people`;
    void s.run(local, () => api.addCubeResult(pour.id, set.id, {
      age_days: age!, tested_on: testedOn || null, loads: loads.map(Number), report: toPhotos(report),
      ...(asks ? { ncr_assignees: assignees.map((p) => p.id) } : {}),
    }));
  };
  const shown = (k: string) => ['age_days', 'tested_on', 'loads', 'report', 'ncr_assignees'].includes(k) || /^loads\.\d+$/.test(k);

  return (
    <StepDrawer open title={`Cube result · ${set.code}`} onClose={onClose} busy={s.busy} cta="Save result" onSubmit={submit} general={s.general || otherErrors(e, shown)}>
      <Field label="Age" required error={e.age_days}>
        <PickOne<number> label="Age in days" value={age} error={e.age_days} options={ages.map((a) => ({ value: a, label: `${a} days` }))} onChange={(v) => { setAge(v); setErrors((x) => dropErrors(x, 'age_days')); }} />
      </Field>
      <Field label="Tested on" error={e.tested_on}>
        <input type="date" value={testedOn} min={set.cast_on} max={orgToday()} onChange={(x) => setTestedOn(x.target.value)} aria-label="Tested on" className={`${inputCls(e.tested_on)} sm:max-w-xs`} />
      </Field>
      <Field label={`Load per cube (kN) · ${size} mm cubes`} required error={e.loads}>
        <ul className="space-y-2">
          {loads.map((l, i) => {
            const st = strengths[i];
            const low = st !== null && t?.each !== null && t?.each !== undefined && st < t.each;
            return (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-3 w-14 shrink-0 text-xs font-semibold text-fg-muted">Cube {i + 1}</span>
                <div className="min-w-0 flex-1 sm:max-w-[10rem]">
                  <input type="number" inputMode="decimal" min={0} step="any" value={l} aria-label={`Cube ${i + 1} load in kN`}
                    onChange={(x) => { setLoads(loads.map((v, j) => (j === i ? x.target.value : v))); setErrors((y) => dropErrors(y, `loads.${i}`, 'loads')); }}
                    className={cx(inputCls(e[`loads.${i}`]), 'h-12 text-lg font-semibold')} />
                  {e[`loads.${i}`] && <p role="alert" className="mt-1 text-xs font-medium text-[var(--tt-danger)]">{e[`loads.${i}`]}</p>}
                </div>
                <span className={cx('mt-3 text-sm tabular-nums', low ? 'font-semibold text-[var(--tt-danger)]' : 'text-fg')}>{st === null ? '—' : `${n2(st)} N/mm²`}</span>
              </li>
            );
          })}
        </ul>
      </Field>
      <div className={cx('rounded-lg border p-3 text-sm', passes === false ? 'border-[var(--tt-danger)]/50 bg-[var(--tt-danger-soft)]' : 'border-line bg-bg-subtle')}>
        <p className="text-fg">
          Average <span className="font-bold tabular-nums">{avg === null ? '—' : n2(avg)}</span>
          <span className="text-fg-muted"> · needs {t?.target == null ? '—' : n2(t.target)} N/mm²{t?.each !== null && t?.each !== undefined ? `, each at least ${n2(t.each)}` : ''}</span>
        </p>
        {passes !== null && <p className={cx('mt-1 font-semibold', passes ? 'text-fg' : 'text-[var(--tt-danger)]')}>{passes ? 'Passes' : 'Fails: an NCR is raised and the pour goes on hold'}</p>}
      </div>
      {asks && (
        <Field label="Assign NCR to" required error={e.ncr_assignees}
          hint={e.ncr_assignees ? undefined : assignees.length > 1 ? 'Any one of them can fix it. The first is the lead.' : 'The test failed. Pick who fixes the NCR; add more if several can.'}>
          <PeoplePicker ariaLabel="Assign NCR to" placeholder="Pick who fixes it" value={assignees} siteId={pour.site.id} error={e.ncr_assignees}
            onChange={(v) => { setAssignees(v); setErrors((x) => dropErrors(x, 'ncr_assignees')); }} />
        </Field>
      )}
      <Field label="Lab report" error={e.report}>
        <PhotoPicker value={report} max={3} upload={uploadFile} accept={REPORT_ACCEPT} error={e.report} label="Add report" ariaLabel="Add lab report" onChange={setReport} />
      </Field>
    </StepDrawer>
  );
}

/** One chip per test age: due date, passed ✓ / failed ✗ / due (red when past the date). */
function DueChips({ set }: { set: CubeSet }) {
  const today = orgToday();
  return (
    <div className="flex flex-wrap gap-1.5">
      {set.due.map((d) => {
        const late = d.state === 'due' && d.due_on < today;
        return (
          <span key={d.age} className={cx('inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
            d.state === 'passed' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
            d.state === 'failed' && 'border-[var(--tt-danger)] bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
            d.state === 'due' && (late ? 'border-[var(--tt-danger)] text-[var(--tt-danger)]' : 'border-line text-fg'))}>
            {d.state === 'passed' && <Check className="h-3 w-3" />}
            {d.state === 'failed' && <X className="h-3 w-3" />}
            {d.age} days · {shortDate(d.due_on)}{d.state === 'due' ? (late ? ' · overdue' : ' · due') : ''}
          </span>
        );
      })}
    </div>
  );
}

/** Cube sets of a pour: how many cast against what IS 456 asks, due tests per age, results, and entering results. */
export function CubesSection({ pour, settings, labs, base, onChange }: { pour: PourDetail; settings: ConcreteSettings | null; labs: Ref[]; base: string; onChange: (d: PourDetail) => void }) {
  const [adding, setAdding] = React.useState(false);
  const [entering, setEntering] = React.useState<CubeSet | null>(null);
  const cast = pour.cube_sets.length;
  const short = cast < pour.samples_needed;
  const canAdd = pour.can.cubes && pour.status !== 'cancelled';

  return (
    <Box title="Cubes" right={canAdd ? <Btn variant="secondary" icon={Plus} onClick={() => setAdding(true)} className="h-10">Add set</Btn> : undefined}>
      <p className={cx('mb-3 text-sm font-semibold', short ? 'text-[var(--tt-danger)]' : 'text-fg')}>
        {cast} of {pour.samples_needed} set{pour.samples_needed === 1 ? '' : 's'} cast
        {short && <span className="font-normal"> · IS 456 asks for {pour.samples_needed} for {m3(pour.actual_m3)} m³</span>}
      </p>
      {!cast ? <p className="text-xs text-fg-muted">No cube sets yet.</p> : (
        <ul className="space-y-3">
          {pour.cube_sets.map((set) => (
            <li key={set.id} className="space-y-2 rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-fg">{set.code}</p>
                  <p className="text-[11px] text-fg-muted">Cast {shortDate(set.cast_on)} · {set.cubes} cubes{set.lab ? ` · ${set.lab.name}` : ''}</p>
                </div>
                {pour.can.results && <Btn icon={FlaskConical} onClick={() => setEntering(set)} className="h-10 px-4">Enter result</Btn>}
              </div>
              <DueChips set={set} />
              {set.results.length > 0 && (
                <div className="-mx-1 overflow-x-auto">
                  <table className="w-full min-w-[560px] border-separate border-spacing-0 text-xs">
                    <thead>
                      <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                        {['Age', 'Tested', 'Strengths N/mm²', 'Average / target', 'Result', 'Report'].map((h) => <th key={h} className="border-b border-line px-1.5 py-1.5">{h}</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      {set.results.map((r) => (
                        <tr key={r.id} className="align-top">
                          <td className="border-b border-line/60 px-1.5 py-1.5 font-semibold">{r.age_days} d</td>
                          <td className="border-b border-line/60 px-1.5 py-1.5 whitespace-nowrap text-fg-muted">{shortDate(r.tested_on)}</td>
                          <td className="border-b border-line/60 px-1.5 py-1.5 tabular-nums">{r.strengths.map(n2).join(', ')}</td>
                          <td className="border-b border-line/60 px-1.5 py-1.5 tabular-nums"><span className="font-semibold">{n2(r.average)}</span><span className="text-fg-muted"> / {n2(r.target)}</span></td>
                          <td className="border-b border-line/60 px-1.5 py-1.5">
                            <span className={cx('inline-flex items-center gap-1 font-semibold', r.passed ? 'text-fg' : 'text-[var(--tt-danger)]')}>
                              {r.passed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}{r.passed ? 'Passed' : 'Failed'}
                            </span>
                            {r.case_id && <Link href={`${base}/case/${r.case_id}`} className="block text-[11px] font-semibold underline underline-offset-2">Open NCR</Link>}
                          </td>
                          <td className="border-b border-line/60 px-1.5 py-1.5"><PhotoGrid photos={r.report} size="xs" empty="—" /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canAdd && <AddSetDrawer open={adding} pour={pour} settings={settings} labs={labs} onClose={() => setAdding(false)} onDone={(d) => { setAdding(false); onChange(d); }} />}
      {pour.can.results && <ResultDrawer set={entering} pour={pour} settings={settings} onClose={() => setEntering(null)} onDone={(d) => { setEntering(null); onChange(d); }} />}
    </Box>
  );
}
