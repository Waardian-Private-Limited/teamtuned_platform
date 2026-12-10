'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Chip, FieldLabel, FieldMessage, OptionCard, Section, TextField } from '@/components/ui/FormControls';
import { Switch } from '@/components/ui/Switch';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import * as api from '../../api/labour.api';
import type { BreakPayVersion, GraceHours, GraceOutMode, PunchGraceVersion, SitePayRules, SitePayRulesResponse, SitePayRulesRow, WeekOffCondition, WeekOffPayVersion } from '../../types/labour.types';
import { placeError } from '../../utils/errors';
import { FormError, Pill, primaryBtn, secondaryBtn, td, th, trCls } from '../shared/Primitives';

/**
 * Dated pay rules: a paid break, full-day pay on week off days and punch grace. Each change applies from its date until the next
 * change, so pay of earlier days stays as it was. The common rules live in labour settings ("Save settings" stores them);
 * each site switches them on or off and may keep its own versions (like site timings, saved per site).
 */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const sorted = <T extends { effectiveFrom: string }>(list: T[]) => [...list].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
/** The version in effect today (latest on or before today). */
const currentOf = <T extends { effectiveFrom: string }>(list: T[]) => [...sorted(list)].reverse().find((v) => v.effectiveFrom <= today()) || null;
const fieldErrorOf = (errors: Record<string, string>, key: string) => Object.entries(errors).find(([k]) => k === key || k.startsWith(`${key}.`))?.[1];
const num = (v: string) => (v.trim() === '' ? NaN : Number(v));
const numText = (v: number | undefined) => (Number.isFinite(v) ? String(v) : '');

function breakSummary(v: BreakPayVersion) {
  if (!v.enabled) return 'No paid break';
  return `${v.start}–${v.end} paid${v.graceMinutes ? ` · ${v.graceMinutes} min grace` : ''}`;
}

function weekOffSummary(v: WeekOffPayVersion) {
  if (!v.enabled) return 'No week off pay';
  const days = (v.days || []).map((d) => DAYS[d]).join(', ');
  const rule = v.condition === 'time'
    ? `in by ${v.start}, out at ${v.end} or later${v.graceMinutes ? ` (${v.graceMinutes} min grace)` : ''}`
    : `worked ${v.minWorked} ${v.condition === 'hours' ? 'h' : 'min'} or more`;
  return `${days}: ${v.fullDayHours} h paid when ${rule}`;
}

function graceSummary(v: PunchGraceVersion) {
  if (!v.enabled) return 'No punch grace';
  const side = (label: string, mins: number | undefined, times: string[] | undefined) => {
    if (!mins) return null;
    return `${label} ${mins} min${v.hours === 'specific' ? ` (${(times || []).join(', ')})` : ''}`;
  };
  const halfHour = v.outMode === 'halfHour';
  const outPart = halfHour ? (v.outGraceMinutes ? `OUT to half hour (${v.outGraceMinutes} min back)` : null) : side('OUT', v.outGraceMinutes, v.outTimes);
  const parts = [side('IN', v.inGraceMinutes, v.inTimes), outPart].filter(Boolean);
  return `${v.hours === 'specific' ? 'Set times' : 'Every hour'}: ${parts.join(' · ')}`;
}

/** One line for the version in effect today, for tables. */
const nowText = <T extends { effectiveFrom: string }>(list: T[], summary: (v: T) => string) => {
  const c = currentOf(list);
  if (c) return summary(c);
  const next = sorted(list)[0];
  return next ? `From ${next.effectiveFrom}: ${summary(next)}` : 'Not set';
};

// ---- version list editor (inline: also used inside the site dialog) ----------------------------------------------------

interface EditorProps<T> {
  value: T[];
  onChange: (v: T[]) => void;
  canEdit: boolean;
  empty: string;
  summary: (v: T) => string;
  onLabel: string;
  /** A new version: the latest enabled one copied (or the defaults), starting today. */
  fresh: (last: T | null) => T;
  /** Drops fields the version does not use. */
  clean: (v: T) => T;
  problems: (v: T) => Record<string, string>;
  fields: (v: T, set: (p: Partial<T>) => void, errors: Record<string, string>) => React.ReactNode;
}

function VersionsEditor<T extends { effectiveFrom: string; enabled: boolean }>(p: EditorProps<T>) {
  const [editing, setEditing] = useState<{ original: T | null; draft: T } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const current = currentOf(p.value);
  const set = (x: Partial<T>) => { setEditing((e) => (e ? { ...e, draft: { ...e.draft, ...x } } : e)); setErrors({}); };
  const start = (original: T | null) => {
    const last = currentOf(p.value) || sorted(p.value).at(-1) || null;
    setEditing({ original, draft: original ? { ...original } : p.fresh(last && last.enabled ? last : null) });
    setErrors({});
  };
  const done = () => {
    if (!editing) return;
    const d = editing.draft;
    const errs = d.enabled ? p.problems(d) : {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.effectiveFrom)) errs.effectiveFrom = 'Choose a date';
    else if (p.value.some((v) => v !== editing.original && v.effectiveFrom === d.effectiveFrom)) errs.effectiveFrom = 'Another change already starts on this date';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const clean = d.enabled ? p.clean(d) : ({ effectiveFrom: d.effectiveFrom, enabled: false } as T);
    p.onChange(sorted([...p.value.filter((v) => v !== editing.original), clean]));
    setEditing(null);
  };

  return (
    <div className="space-y-3">
      {!p.value.length ? <p className="text-sm text-fg-muted">{p.empty}</p> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[28rem] border-separate border-spacing-0">
            <thead><tr><th className={th}>From</th><th className={th}>Rule</th>{p.canEdit && <th className={th} />}</tr></thead>
            <tbody>
              {sorted(p.value).reverse().map((v) => (
                <tr key={v.effectiveFrom} className={trCls}>
                  <td className={`${td} whitespace-nowrap tabular-nums`}>
                    <div className="font-semibold">{v.effectiveFrom}</div>
                    {v === current ? <Pill tone="dark">In effect</Pill> : v.effectiveFrom > today() ? <Pill tone="neutral">Upcoming</Pill> : null}
                  </td>
                  <td className={`${td} text-xs sm:text-sm`}>{p.summary(v)}</td>
                  {p.canEdit && (
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <button type="button" className="text-xs font-semibold text-fg hover:underline" onClick={() => start(v)}>Edit</button>
                      <button type="button" className="ml-3 text-xs font-semibold text-fg-muted hover:text-fg" onClick={() => p.onChange(p.value.filter((x) => x !== v))}>Remove</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {p.canEdit && !editing && <button type="button" className={secondaryBtn} onClick={() => start(null)}>Add change</button>}
      {editing && (
        <div className="space-y-4 rounded-xl border border-line bg-bg-subtle/50 p-3 sm:p-4">
          <TextField label="Effective from" type="date" value={editing.draft.effectiveFrom} error={errors.effectiveFrom}
            hint="Applies to work days from this date until the next change. Earlier days keep the rule before it." onChange={(v) => set({ effectiveFrom: v } as Partial<T>)} />
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm font-semibold text-fg">{p.onLabel}</p>
            <Switch label={p.onLabel} checked={editing.draft.enabled} onChange={(enabled) => set({ enabled } as Partial<T>)} />
          </div>
          {editing.draft.enabled && p.fields(editing.draft, set, errors)}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={primaryBtn} onClick={done}>Done</button>
            <button type="button" className={secondaryBtn} onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- paid break --------------------------------------------------------------------------------------------------------

export function BreakPayEditor({ value, onChange, canEdit }: { value: BreakPayVersion[]; onChange: (v: BreakPayVersion[]) => void; canEdit: boolean }) {
  return (
    <VersionsEditor<BreakPayVersion>
      value={value} onChange={onChange} canEdit={canEdit} empty="No paid break set." summary={breakSummary} onLabel="Pay the break"
      fresh={(last) => ({ start: '13:00', end: '14:00', graceMinutes: 10, ...(last || {}), effectiveFrom: today(), enabled: true })}
      clean={(d) => ({ effectiveFrom: d.effectiveFrom, enabled: true, start: d.start, end: d.end, graceMinutes: d.graceMinutes })}
      problems={(d) => {
        const e: Record<string, string> = {};
        if (!d.start) e.start = 'Enter the start';
        if (!d.end) e.end = 'Enter the end';
        else if (d.end === d.start) e.end = 'The end must differ from the start';
        const g = Number(d.graceMinutes);
        if (!Number.isFinite(g) || g < 0 || g > 120) e.graceMinutes = 'Enter 0 to 120 minutes';
        return e;
      }}
      fields={(d, set, errs) => (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="Break from" type="time" value={d.start || ''} error={errs.start} onChange={(v) => set({ start: v })} />
            <TextField label="Break until" type="time" value={d.end || ''} error={errs.end} onChange={(v) => set({ end: v })} />
          </div>
          <TextField label="Grace (minutes)" inputMode="numeric" value={numText(d.graceMinutes)} error={errs.graceMinutes}
            hint="With 13:00–14:00 and 10 min grace, an OUT and IN between 12:50 and 14:10 qualify." onChange={(v) => set({ graceMinutes: num(v) })} />
        </div>
      )}
    />
  );
}

export function BreakPaySection({ value, onChange, errors, canEdit }: { value: BreakPayVersion[]; onChange: (v: BreakPayVersion[]) => void; errors: Record<string, string>; canEdit: boolean }) {
  return (
    <Section title="Paid break (common)" description="Labour who stay in through the break are already paid for it. Labour who punch out and back in inside the break are paid the time away too, up to the break length. Labour who go out and do not come back inside the break get nothing extra. Applies only at sites where paid break is switched on below. Click Save settings to store changes.">
      <BreakPayEditor value={value} onChange={onChange} canEdit={canEdit} />
      <FormError message={fieldErrorOf(errors, 'breakPay') || ''} />
    </Section>
  );
}

// ---- week off pay ------------------------------------------------------------------------------------------------------

const CONDITIONS: Array<{ value: WeekOffCondition; title: string; description: string }> = [
  { value: 'hours', title: 'Hours worked', description: 'They get a full day when they work at least this many hours.' },
  { value: 'minutes', title: 'Minutes worked', description: 'They get a full day when they work at least this many minutes.' },
  { value: 'time', title: 'Specific time', description: 'Full day when in by the start and out at the end (grace allowed), e.g. 08:00 to 13:00.' },
];

export function WeekOffPayEditor({ value, onChange, canEdit, standardHours }: { value: WeekOffPayVersion[]; onChange: (v: WeekOffPayVersion[]) => void; canEdit: boolean; standardHours: number }) {
  return (
    <VersionsEditor<WeekOffPayVersion>
      value={value} onChange={onChange} canEdit={canEdit} empty="No week off pay set." summary={weekOffSummary} onLabel="Pay a full day on week offs"
      fresh={(last) => ({
        days: [0], condition: 'time', minWorked: 4, start: '08:00', end: '13:00', graceMinutes: 15, fullDayHours: standardHours || 8,
        ...(last || {}), effectiveFrom: today(), enabled: true,
      })}
      clean={(d) => {
        const out: WeekOffPayVersion = { effectiveFrom: d.effectiveFrom, enabled: true, days: d.days, condition: d.condition, fullDayHours: d.fullDayHours };
        if (d.condition === 'time') Object.assign(out, { start: d.start, end: d.end, graceMinutes: d.graceMinutes });
        else out.minWorked = d.minWorked;
        return out;
      }}
      problems={(d) => {
        const e: Record<string, string> = {};
        if (!d.days?.length) e.days = 'Choose at least one day';
        const full = Number(d.fullDayHours);
        if (!Number.isFinite(full) || full < 0.5 || full > 24) e.fullDayHours = 'Enter 0.5 to 24 hours';
        if (d.condition === 'time') {
          if (!d.start) e.start = 'Enter the start';
          if (!d.end) e.end = 'Enter the end';
          else if (d.end === d.start) e.end = 'The end must differ from the start';
          const g = Number(d.graceMinutes);
          if (!Number.isFinite(g) || g < 0 || g > 240) e.graceMinutes = 'Enter 0 to 240 minutes';
        } else {
          const m = Number(d.minWorked);
          const [lo, hi] = d.condition === 'hours' ? [0.25, 24] : [1, 1440];
          if (!Number.isFinite(m) || m < lo || m > hi) e.minWorked = `Enter ${lo} to ${hi}`;
        }
        return e;
      }}
      fields={(d, set, errs) => (
        <div className="space-y-4">
          <div>
            <FieldLabel label="Week off days" />
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((name, i) => (
                <Chip key={name} active={!!d.days?.includes(i)} onClick={() => set({ days: d.days?.includes(i) ? d.days.filter((x) => x !== i) : [...(d.days || []), i].sort((a, b) => a - b) })}>{name}</Chip>
              ))}
            </div>
            <FieldMessage error={errs.days} />
          </div>
          <TextField label="Hours of a full day" inputMode="decimal" value={numText(d.fullDayHours)} error={errs.fullDayHours}
            hint="A day meeting the rule pays at least these hours × day rate (hajri labour: 1 hajri). Working longer pays as worked." onChange={(v) => set({ fullDayHours: num(v) })} />
          <div>
            <FieldLabel label="Full day when" />
            <div className="grid gap-2">
              {CONDITIONS.map((c) => <OptionCard key={c.value} selected={d.condition === c.value} onClick={() => set({ condition: c.value })} title={c.title} description={c.description} />)}
            </div>
          </div>
          {d.condition === 'time' ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <TextField label="In by" type="time" value={d.start || ''} error={errs.start} onChange={(v) => set({ start: v })} />
                <TextField label="Out at or after" type="time" value={d.end || ''} error={errs.end} onChange={(v) => set({ end: v })} />
              </div>
              <TextField label="Grace (minutes)" inputMode="numeric" value={numText(d.graceMinutes)} error={errs.graceMinutes}
                hint={`With ${d.start || '08:00'}–${d.end || '13:00'} and ${numText(d.graceMinutes) || 0} min grace: IN up to ${numText(d.graceMinutes) || 0} min late and OUT up to ${numText(d.graceMinutes) || 0} min early still pay the full ${numText(d.fullDayHours) || '8'} h, whether they leave at the end or stay till later. IN later than the grace = paid as worked, like a normal day.`}
                onChange={(v) => set({ graceMinutes: num(v) })} />
            </>
          ) : (
            <TextField label={d.condition === 'hours' ? 'Hours worked at least' : 'Minutes worked at least'} inputMode="decimal"
              value={numText(d.minWorked)} error={errs.minWorked} onChange={(v) => set({ minWorked: num(v) })} />
          )}
        </div>
      )}
    />
  );
}

export function WeekOffPaySection({ value, onChange, errors, canEdit, standardHours }: {
  value: WeekOffPayVersion[]; onChange: (v: WeekOffPayVersion[]) => void; errors: Record<string, string>; canEdit: boolean; standardHours: number;
}) {
  return (
    <Section title="Week off pay (common)" description="Labour who work on a week off day and meet the rule are paid a full day (the hours you set × day rate, or 1 hajri). A longer day is paid as worked. Applies only at sites where week off pay is switched on below. Click Save settings to store changes.">
      <WeekOffPayEditor value={value} onChange={onChange} canEdit={canEdit} standardHours={standardHours} />
      <FormError message={fieldErrorOf(errors, 'weekOffPay') || ''} />
    </Section>
  );
}

// ---- punch grace -------------------------------------------------------------------------------------------------------

const HOURS: Array<{ value: GraceHours; title: string; description: string }> = [
  { value: 'all', title: 'Every hour', description: 'Rounds to any full hour: IN 09:13 counts from 09:00, OUT 18:47 counts till 19:00.' },
  { value: 'specific', title: 'Set times', description: 'Rounds only to the times you list, e.g. IN 08:10 counts from 08:00.' },
];

const OUT_MODES: Array<{ value: GraceOutMode; title: string; description: string }> = [
  { value: 'forward', title: 'Forward only', description: 'OUT within the grace before the hour counts till it: 18:47 counts till 19:00. Never cuts.' },
  { value: 'halfHour', title: 'Half-hour steps', description: 'Every OUT goes to :00 or :30. Grace 15: 18:12 → 18:00, 18:16 → 18:30, 18:40 → 18:30, 18:46 → 19:00. Can cut pay.' },
];

/** A short list of HH:MM times: chips with remove, a time field and Add. */
function TimesField({ label, value, onChange, error }: { label: string; value: string[]; onChange: (v: string[]) => void; error?: string }) {
  const [next, setNext] = useState('');
  const add = () => {
    if (!next || value.includes(next)) return;
    onChange([...value, next].sort());
    setNext('');
  };
  return (
    <div>
      <FieldLabel label={label} />
      {value.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {value.map((t) => <Chip key={t} active onClick={() => onChange(value.filter((x) => x !== t))}>{t} ×</Chip>)}
        </div>
      )}
      <div className="flex items-end gap-2">
        <div className="flex-1"><TextField label="Time" type="time" value={next} onChange={setNext} /></div>
        <button type="button" className={secondaryBtn} disabled={!next} onClick={add}>Add</button>
      </div>
      <FieldMessage error={error} />
    </div>
  );
}

const graceText = (v: number | undefined) => numText(v) || '0';

export function PunchGraceEditor({ value, onChange, canEdit }: { value: PunchGraceVersion[]; onChange: (v: PunchGraceVersion[]) => void; canEdit: boolean }) {
  return (
    <VersionsEditor<PunchGraceVersion>
      value={value} onChange={onChange} canEdit={canEdit} empty="No punch grace set." summary={graceSummary} onLabel="Round punches within the grace"
      fresh={(last) => ({ hours: 'all', inGraceMinutes: 15, outGraceMinutes: 15, outMode: 'forward', inTimes: [], outTimes: [], ...(last || {}), effectiveFrom: today(), enabled: true })}
      clean={(d) => {
        const outMode = d.outMode || 'forward';
        const out: PunchGraceVersion = { effectiveFrom: d.effectiveFrom, enabled: true, hours: d.hours, inGraceMinutes: d.inGraceMinutes || 0, outGraceMinutes: d.outGraceMinutes || 0, outMode };
        if (d.hours === 'specific') {
          if (out.inGraceMinutes) out.inTimes = d.inTimes;
          if (out.outGraceMinutes && outMode === 'forward') out.outTimes = d.outTimes;
        }
        return out;
      }}
      problems={(d) => {
        const e: Record<string, string> = {};
        const g = (v: number | undefined) => Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= 59;
        if (!g(d.inGraceMinutes)) e.inGraceMinutes = 'Enter 0 to 59 minutes';
        if (!g(d.outGraceMinutes)) e.outGraceMinutes = 'Enter 0 to 59 minutes';
        else if (d.outMode === 'halfHour' && Number(d.outGraceMinutes) > 29) e.outGraceMinutes = 'Enter 0 to 29 minutes for half-hour steps';
        if (!e.inGraceMinutes && !e.outGraceMinutes && !d.inGraceMinutes && !d.outGraceMinutes) e.inGraceMinutes = 'Set grace for IN, OUT or both';
        if (d.hours === 'specific') {
          if (d.inGraceMinutes && !d.inTimes?.length) e.inTimes = 'Add at least one IN time';
          if (d.outGraceMinutes && d.outMode !== 'halfHour' && !d.outTimes?.length) e.outTimes = 'Add at least one OUT time';
        }
        return e;
      }}
      fields={(d, set, errs) => (
        <div className="space-y-4">
          <div>
            <FieldLabel label="Round to" />
            <div className="grid gap-2 sm:grid-cols-2">
              {HOURS.map((h) => <OptionCard key={h.value} selected={d.hours === h.value} onClick={() => set({ hours: h.value })} title={h.title} description={h.description} />)}
            </div>
          </div>
          <div>
            <FieldLabel label="OUT rounding" />
            <div className="grid gap-2 sm:grid-cols-2">
              {OUT_MODES.map((m) => <OptionCard key={m.value} selected={(d.outMode || 'forward') === m.value} onClick={() => set({ outMode: m.value })} title={m.title} description={m.description} />)}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label="IN grace (minutes)" inputMode="numeric" value={numText(d.inGraceMinutes)} error={errs.inGraceMinutes}
              hint={d.inGraceMinutes ? `IN up to ${graceText(d.inGraceMinutes)} min after ${d.hours === 'specific' ? 'a set time' : 'the hour'} counts from it. 0 = off.` : '0 = IN times are not rounded.'}
              onChange={(v) => set({ inGraceMinutes: v.trim() === '' ? 0 : num(v) })} />
            <TextField label="OUT grace (minutes)" inputMode="numeric" value={numText(d.outGraceMinutes)} error={errs.outGraceMinutes}
              hint={!d.outGraceMinutes ? '0 = OUT times are not rounded.'
                : d.outMode === 'halfHour' ? `OUT up to ${graceText(d.outGraceMinutes)} min after :00 or :30 counts till it; later counts till the next :00 or :30. 0 = off.`
                : `OUT up to ${graceText(d.outGraceMinutes)} min before ${d.hours === 'specific' ? 'a set time' : 'the hour'} counts till it. 0 = off.`}
              onChange={(v) => set({ outGraceMinutes: v.trim() === '' ? 0 : num(v) })} />
          </div>
          {d.hours === 'specific' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {!!d.inGraceMinutes && <TimesField label="IN times" value={d.inTimes || []} error={errs.inTimes} onChange={(inTimes) => set({ inTimes })} />}
              {!!d.outGraceMinutes && d.outMode !== 'halfHour' && <TimesField label="OUT times" value={d.outTimes || []} error={errs.outTimes} onChange={(outTimes) => set({ outTimes })} />}
            </div>
          )}
        </div>
      )}
    />
  );
}

export function PunchGraceSection({ value, onChange, errors, canEdit }: { value: PunchGraceVersion[]; onChange: (v: PunchGraceVersion[]) => void; errors: Record<string, string>; canEdit: boolean }) {
  return (
    <Section title="Punch grace (common)" description="Rounds the first IN of the day back when it falls within the grace, and the last OUT forward (or to half-hour steps), for pay and hours only: the punches stay as recorded. Later IN counts as punched. Applies only at sites where punch grace is switched on below. Click Save settings to store changes.">
      <PunchGraceEditor value={value} onChange={onChange} canEdit={canEdit} />
      <FormError message={fieldErrorOf(errors, 'punchGrace') || ''} />
    </Section>
  );
}

// ---- per site ----------------------------------------------------------------------------------------------------------

function ruleCell(on: boolean, own: boolean, text: string) {
  if (!on) return <Pill tone="neutral">Off</Pill>;
  return <div className="space-y-1">{own ? <Pill tone="dark">Own rule</Pill> : <Pill tone="neutral">Common</Pill>}<div className="text-xs text-fg-muted">{text}</div></div>;
}

/**
 * Each site: paid break, week off pay and punch grace on/off, each following the common rule or its own dated versions.
 * `refreshKey` reloads after the common rules are saved.
 */
export function SitePayRulesSection({ canEdit, refreshKey, standardHours }: { canEdit: boolean; refreshKey: number; standardHours: number }) {
  const [data, setData] = useState<SitePayRulesResponse | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<SitePayRulesRow | null>(null);

  const load = useCallback(() => {
    api.getSitePayRules().then((r) => { setData(r); setError(''); }).catch((e) => setError(messageOf(e)));
  }, []);
  useEffect(() => { load(); }, [load, refreshKey]);

  const reset = async (row: SitePayRulesRow) => {
    try {
      await api.resetSitePayRules(row.siteId);
      showSuccess(`Pay rules switched off for ${row.siteName}`);
      load();
    } catch (e) { setError(messageOf(e)); }
  };

  return (
    <Section title="Site pay rules" description="Paid break, week off pay and punch grace are off at every site until switched on here. A switched-on site uses the common rule above or its own.">
      <FormError message={error} />
      {!data ? <div className="h-24 animate-pulse rounded-xl bg-bg-subtle" /> : data.sites.length === 0 ? <p className="text-sm text-fg-muted">No sites.</p> : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[52rem] border-separate border-spacing-0">
            <thead><tr><th className={th}>Site</th><th className={th}>Paid break</th><th className={th}>Week off pay</th><th className={th}>Punch grace</th>{canEdit && <th className={th} />}</tr></thead>
            <tbody>
              {data.sites.map((row) => (
                <tr key={row.siteId} className={trCls}>
                  <td className={td}><div className="font-semibold">{row.siteName}</div>{row.override && (row.override.payBreak || row.override.payWeekOff || row.override.payGrace) ? <Pill tone="dark">On</Pill> : <Pill tone="neutral">Off</Pill>}</td>
                  <td className={td}>{ruleCell(row.effective.payBreak, row.effective.breakOwn, nowText(row.effective.breakPay, breakSummary))}</td>
                  <td className={td}>{ruleCell(row.effective.payWeekOff, row.effective.weekOffOwn, nowText(row.effective.weekOffPay, weekOffSummary))}</td>
                  <td className={td}>{ruleCell(row.effective.payGrace, row.effective.graceOwn, nowText(row.effective.punchGrace, graceSummary))}</td>
                  {canEdit && (
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <button type="button" className="text-xs font-semibold text-fg hover:underline" onClick={() => setEditing(row)}>{row.override ? 'Edit' : 'Switch on'}</button>
                      {row.override && <button type="button" className="ml-3 text-xs font-semibold text-fg-muted hover:text-fg" onClick={() => reset(row)}>Turn off</button>}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && data && <SiteDialog row={editing} common={data.default} standardHours={standardHours} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </Section>
  );
}

function RuleChoice({ title, on, onToggle, own, onOwn, commonText, children }: {
  title: string; on: boolean; onToggle: (v: boolean) => void; own: boolean; onOwn: (v: boolean) => void; commonText: string; children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-line p-3 sm:p-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm font-bold text-fg">{title}</p>
        <Switch label={title} checked={on} onChange={onToggle} />
      </div>
      {on && (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            <OptionCard selected={!own} onClick={() => onOwn(false)} title="Common rule" description={commonText} />
            <OptionCard selected={own} onClick={() => onOwn(true)} title="Own rule for this site" description="Dated changes for this site only." />
          </div>
          {own && children}
        </>
      )}
    </div>
  );
}

function SiteDialog({ row, common, standardHours, onClose, onSaved }: {
  row: SitePayRulesRow; common: SitePayRulesResponse['default']; standardHours: number; onClose: () => void; onSaved: () => void;
}) {
  const [value, setValue] = useState<SitePayRules>(() => ({
    payBreak: false, payWeekOff: false, payGrace: false, breakPay: null, weekOffPay: null, punchGrace: null, ...(row.override || {}),
  }));
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (p: Partial<SitePayRules>) => { setValue((v) => ({ ...v, ...p })); setFormError(''); };

  const save = async () => {
    setBusy(true);
    try {
      // A switched-off rule keeps its own versions, so switching it back on restores them.
      await api.saveSitePayRules(row.siteId, value);
      showSuccess(`Pay rules saved for ${row.siteName}`);
      onSaved();
    } catch (err) {
      setFormError(placeError(err).error.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title={`Pay rules · ${row.siteName}`} maxWidthClassName="max-w-2xl"
      footer={<><button type="button" className={secondaryBtn} onClick={onClose}>Cancel</button><button type="button" disabled={busy} className={primaryBtn} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></>}>
      <div className="space-y-3">
        <RuleChoice title="Pay break at this site" on={value.payBreak} onToggle={(payBreak) => set({ payBreak })}
          own={value.breakPay !== null} onOwn={(own) => set({ breakPay: own ? value.breakPay ?? [...common.breakPay] : null })} commonText={nowText(common.breakPay, breakSummary)}>
          <BreakPayEditor value={value.breakPay || []} onChange={(breakPay) => set({ breakPay })} canEdit />
        </RuleChoice>
        <RuleChoice title="Pay week off at this site" on={value.payWeekOff} onToggle={(payWeekOff) => set({ payWeekOff })}
          own={value.weekOffPay !== null} onOwn={(own) => set({ weekOffPay: own ? value.weekOffPay ?? [...common.weekOffPay] : null })} commonText={nowText(common.weekOffPay, weekOffSummary)}>
          <WeekOffPayEditor value={value.weekOffPay || []} onChange={(weekOffPay) => set({ weekOffPay })} canEdit standardHours={standardHours} />
        </RuleChoice>
        <RuleChoice title="Punch grace at this site" on={value.payGrace} onToggle={(payGrace) => set({ payGrace })}
          own={value.punchGrace !== null} onOwn={(own) => set({ punchGrace: own ? value.punchGrace ?? [...(common.punchGrace || [])] : null })} commonText={nowText(common.punchGrace || [], graceSummary)}>
          <PunchGraceEditor value={value.punchGrace || []} onChange={(punchGrace) => set({ punchGrace })} canEdit />
        </RuleChoice>
        <p className="text-[11px] text-fg-muted">Switching a rule off at a site stops it for every day there, past days too. To stop it from a date only, use an own rule with a change that turns it off from that date.</p>
        <FormError message={formError} />
      </div>
    </Dialog>
  );
}
