'use client';

import React from 'react';
import { Plus, RotateCcw, Save, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { formatDate, orgToday } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card } from '@/features/performance/components/ui';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import { meta } from '../../api/inspections.api';
import * as api from '../../api/dpr.api';
import { DPR_SECTIONS, type DprSection, type DprSettings } from '../../api/dpr.api';
import { SECTION_LABEL } from '../../constants/dpr.constants';
import { mini, miniHead } from '../billing/parts';
import { dropErrors, otherErrors, PickOne } from '../ui';

type ListKey = 'activities' | 'machinery' | 'hindrance_reasons' | 'units';

/** The settings as the form holds them: numbers as typed. */
interface Draft {
  sections: DprSettings['sections'];
  min_photos: string;
  backdate_days: number;
  submit_by: string;
  remind_after_minutes: string;
  activities: string[];
  machinery: string[];
  hindrance_reasons: string[];
  units: string[];
}

const toDraft = (s: DprSettings): Draft => ({
  sections: JSON.parse(JSON.stringify(s.sections)),
  min_photos: String(s.min_photos),
  backdate_days: s.backdate_days,
  submit_by: s.submit_by,
  remind_after_minutes: String(s.remind_after_minutes),
  activities: [...s.activities],
  machinery: [...s.machinery],
  hindrance_reasons: [...s.hindrance_reasons],
  units: [...s.units],
});
const toBody = (d: Draft): DprSettings => ({
  sections: d.sections,
  min_photos: Number(d.min_photos),
  backdate_days: d.backdate_days,
  submit_by: d.submit_by,
  remind_after_minutes: Number(d.remind_after_minutes),
  activities: d.activities,
  machinery: d.machinery,
  hindrance_reasons: d.hindrance_reasons,
  units: d.units,
});

const int = (v: string) => /^\d+$/.test(v.trim());
function check(d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!int(d.min_photos) || Number(d.min_photos) > 20) e.min_photos = 'Photos: 0 to 20';
  if (!int(d.remind_after_minutes) || Number(d.remind_after_minutes) > 600) e.remind_after_minutes = 'Minutes: 0 to 600';
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.submit_by)) e.submit_by = 'Pick a time';
  if (!d.hindrance_reasons.length) e.hindrance_reasons = 'Keep at least one reason';
  if (!d.units.length) e.units = 'Keep at least one unit';
  return e;
}

const BACKDATE = Array.from({ length: 8 }, (_, i) => ({ value: i, label: i === 0 ? 'Today only' : `${i} day${i === 1 ? '' : 's'}` }));

/** Add / remove chips. New words are typed once here, then picked on the report. */
function ChipList({ label, items, onChange, error, max, maxLength, disabled, keep }: {
  label: string; items: string[]; onChange: (v: string[]) => void; error?: string; max: number; maxLength: number; disabled?: boolean;
  /** Cannot be removed (shown with no cross). */
  keep?: string[];
}) {
  const [text, setText] = React.useState('');
  const [local, setLocal] = React.useState('');
  const add = () => {
    const v = text.trim();
    if (!v) return;
    if (items.some((x) => x.toLowerCase() === v.toLowerCase())) { setLocal('Already in the list'); return; }
    if (items.length >= max) { setLocal(`At most ${max}`); return; }
    onChange([...items, v]); setText(''); setLocal('');
  };
  const err = local || error;
  return (
    <div className="space-y-2">
      <ul className={cx('flex flex-wrap gap-1.5 rounded-lg', error && 'outline outline-1 outline-offset-4 outline-[var(--tt-danger)]')} aria-label={label}>
        {items.map((x) => (
          <li key={x} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface pl-3 pr-1 text-xs font-semibold text-fg sm:text-[13px]">
            {x}
            {!disabled && !keep?.includes(x) ? (
              <button type="button" aria-label={`Remove ${x}`} onClick={() => onChange(items.filter((y) => y !== x))} className="flex h-7 w-7 items-center justify-center rounded-full text-fg-muted hover:bg-bg-subtle hover:text-fg"><X className="h-3.5 w-3.5" /></button>
            ) : <span className="w-2" />}
          </li>
        ))}
        {!items.length && <li className="text-xs text-fg-muted">None yet.</li>}
      </ul>
      {!disabled && (
        <div className="flex max-w-md items-center gap-2">
          <input value={text} maxLength={maxLength} placeholder="Add one" aria-label={`Add to ${label}`} aria-invalid={Boolean(local)}
            onChange={(e) => { setText(e.target.value); setLocal(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} className={inputCls(local)} />
          <Btn variant="secondary" size="field" icon={Plus} onClick={add}>Add</Btn>
        </div>
      )}
      {err && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{err}</p>}
    </div>
  );
}

interface SiteRow { id: number; name: string; starts_on: string; active: boolean; saved: { starts_on: string; active: boolean } | null }

/** Each site in reach: the date it moves to the new daily report, and on / off. Saved one site at a time. */
function SitesBlock({ result, onSaved }: { result: api.DprSettingsResult; onSaved: (r: api.DprSettingsResult) => void }) {
  const reach = useAsync(() => meta(null), []);
  const [rows, setRows] = React.useState<SiteRow[]>([]);
  const [errors, setErrors] = React.useState<Record<number, string>>({});
  const [busy, setBusy] = React.useState<number | null>(null);
  React.useEffect(() => {
    if (!reach.data) return;
    const on = new Map(result.sites.map((s) => [s.site_id, s]));
    setRows(reach.data.sites.map((s) => {
      const x = on.get(s.id);
      return { id: s.id, name: s.code ? `${s.name} (${s.code})` : s.name, starts_on: x?.starts_on || '', active: Boolean(x?.active), saved: x ? { starts_on: x.starts_on, active: x.active } : null };
    }));
  }, [reach.data, result.sites]);

  const set = (id: number, p: Partial<SiteRow>) => { setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x))); setErrors((e) => ({ ...e, [id]: '' })); };
  const dirty = (r: SiteRow) => (r.saved ? r.saved.starts_on !== r.starts_on || r.saved.active !== r.active : r.active || Boolean(r.starts_on));
  async function save(r: SiteRow) {
    if (!r.starts_on) { setErrors((e) => ({ ...e, [r.id]: 'Pick the date the site starts' })); return; }
    setBusy(r.id);
    try {
      const out = await api.saveSite(r.id, { starts_on: r.starts_on, active: r.active });
      onSaved(out);
      showSuccess(r.active ? `${r.name} is on the daily report from ${formatDate(r.starts_on)}` : `${r.name} is off the daily report`);
    } catch (err) { const f = fieldErrorsOf(err); setErrors((e) => ({ ...e, [r.id]: f.fields.starts_on || f.general || Object.values(f.fields)[0] || '' })); } finally { setBusy(null); }
  }

  return (
    <Card title="Sites on the daily report" note="Days before the start date are never missing">
      {reach.error ? <p className="text-sm text-[var(--tt-danger)]">{reach.error}</p>
        : reach.loading && !reach.data ? <TableSkeleton rows={4} columns={4} />
          : !rows.length ? <p className="text-xs text-fg-muted">No sites in your reach.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse">
                <thead><tr><th className={miniHead}>Site</th><th className={cx(miniHead, 'w-48')}>Starts on</th><th className={cx(miniHead, 'w-24')}>On</th><th className={cx(miniHead, 'w-28')} /></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td className={cx(mini, 'align-middle font-semibold')}>
                        {r.name}
                        {r.saved && !r.saved.active && <span className="block text-[11px] font-normal text-fg-muted">Off</span>}
                      </td>
                      <td className={mini}>
                        <input type="date" value={r.starts_on} aria-label={`${r.name} starts on`} aria-invalid={Boolean(errors[r.id])}
                          onChange={(e) => set(r.id, { starts_on: e.target.value })} className={inputCls(errors[r.id])} />
                        {errors[r.id] && <p role="alert" className="mt-1 text-xs font-medium text-[var(--tt-danger)]">{errors[r.id]}</p>}
                      </td>
                      <td className={cx(mini, 'align-middle')}>
                        <Switch checked={r.active} onChange={(active) => set(r.id, { active, starts_on: active && !r.starts_on ? orgToday() : r.starts_on })} label={`${r.name} on the daily report`} />
                      </td>
                      <td className={cx(mini, 'align-middle text-right')}>
                        {dirty(r) && <Btn size="sm" icon={Save} loading={busy === r.id} onClick={() => void save(r)}>Save</Btn>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
    </Card>
  );
}

/**
 * The new daily report (BMS phase 9): which sections show and which must be filled, photos, the time it is due and the
 * reminder, how far back a report can be started, the pick lists, and the sites on it. BMS setup only.
 */
export function DprTab() {
  const data = useAsync(() => api.settings(), []);
  const [d, setD] = React.useState<Draft | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const saved = data.data?.settings;
  React.useEffect(() => { if (saved) setD(toDraft(saved)); }, [saved]);
  const ro = !data.data?.can.setup;

  if (data.error) return <p className="text-sm text-[var(--tt-danger)]">{data.error} <button type="button" onClick={() => void data.refetch()} className="underline">Retry</button></p>;
  if (!d || !data.data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={3} /></div>;

  const set = (p: Partial<Draft>, ...keys: string[]) => { setD({ ...d, ...p }); if (keys.length) setErrors((e) => dropErrors(e, ...keys)); };
  const setSection = (k: DprSection, p: Partial<{ on: boolean; required: boolean }>) => {
    const next = { ...d.sections[k], ...p };
    if (!next.on) next.required = false;
    set({ sections: { ...d.sections, [k]: next } });
  };
  const setList = (k: ListKey) => (v: string[]) => set({ [k]: v } as Partial<Draft>, k);

  async function save() {
    setGeneral('');
    const e = check(d!);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const out = await api.saveSettings(toBody(d!));
      data.setData(out);
      showSuccess('Daily report saved');
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }

  const shown = (k: string) => ['min_photos', 'submit_by', 'remind_after_minutes', 'backdate_days', 'activities', 'machinery', 'hindrance_reasons', 'units'].includes(k);
  const rest = general || otherErrors(errors, shown);

  return (
    <div className="flex flex-col gap-3">
      {!ro && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" icon={RotateCcw} onClick={() => { setD(toDraft(data.data!.defaults)); setErrors({}); }}>Reset to standard</Btn>
          <Btn icon={Save} loading={busy} onClick={() => void save()}>Save</Btn>
        </div>
      )}

      <Card title="Sections" note="A section that is off is not shown. A required one must be filled before sending.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse">
            <thead><tr><th className={miniHead}>Section</th><th className={cx(miniHead, 'w-24')}>On</th><th className={cx(miniHead, 'w-24')}>Required</th></tr></thead>
            <tbody>
              {DPR_SECTIONS.map((k) => (
                <tr key={k} className={cx(!d.sections[k].on && 'opacity-70')}>
                  <td className={cx(mini, 'align-middle font-semibold')}>{SECTION_LABEL[k]}</td>
                  <td className={cx(mini, 'align-middle')}><Switch checked={d.sections[k].on} disabled={ro} onChange={(on) => setSection(k, { on })} label={`${SECTION_LABEL[k]} on`} /></td>
                  <td className={cx(mini, 'align-middle')}><Switch checked={d.sections[k].required} disabled={ro || !d.sections[k].on} onChange={(required) => setSection(k, { required })} label={`${SECTION_LABEL[k]} required`} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Photos, time and reminder">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Least photos" error={errors.min_photos} hint="0 to 20">
            <input type="number" min={0} max={20} step={1} value={d.min_photos} disabled={ro} aria-label="Least photos" aria-invalid={Boolean(errors.min_photos)}
              onChange={(e) => set({ min_photos: e.target.value }, 'min_photos')} className={inputCls(errors.min_photos)} />
          </Field>
          <Field label="Send by" error={errors.submit_by} hint="Org time">
            <input type="time" value={d.submit_by} disabled={ro} aria-label="Send by" aria-invalid={Boolean(errors.submit_by)}
              onChange={(e) => set({ submit_by: e.target.value }, 'submit_by')} className={inputCls(errors.submit_by)} />
          </Field>
          <Field label="Remind after (minutes)" error={errors.remind_after_minutes} hint="When nothing is sent by then, site in-charges and recent fillers are reminded">
            <input type="number" min={0} max={600} step={5} value={d.remind_after_minutes} disabled={ro} aria-label="Remind after minutes" aria-invalid={Boolean(errors.remind_after_minutes)}
              onChange={(e) => set({ remind_after_minutes: e.target.value }, 'remind_after_minutes')} className={inputCls(errors.remind_after_minutes)} />
          </Field>
        </div>
        <Field label="How far back a report can be started" error={errors.backdate_days}>
          <PickOne<number> label="Days back" value={d.backdate_days} options={BACKDATE} disabled={ro} error={errors.backdate_days} onChange={(v) => set({ backdate_days: v }, 'backdate_days')} />
        </Field>
      </Card>

      <Card title="Pick lists" note="People pick from these on the report">
        <div className="grid gap-5 lg:grid-cols-2">
          <Field label="Other work (not in a workflow)">
            <ChipList label="Other work" items={d.activities} max={200} maxLength={160} disabled={ro} error={errors.activities} onChange={setList('activities')} />
          </Field>
          <Field label="Machinery">
            <ChipList label="Machinery" items={d.machinery} max={100} maxLength={80} disabled={ro} error={errors.machinery} onChange={setList('machinery')} />
          </Field>
          <Field label="Hindrance reasons" hint="Keep Other: it asks for a note">
            <ChipList label="Hindrance reasons" items={d.hindrance_reasons} max={60} maxLength={80} disabled={ro} error={errors.hindrance_reasons} keep={['Other']} onChange={setList('hindrance_reasons')} />
          </Field>
          <Field label="Units">
            <ChipList label="Units" items={d.units} max={40} maxLength={20} disabled={ro} error={errors.units} onChange={setList('units')} />
          </Field>
        </div>
      </Card>

      <SitesBlock result={data.data} onSaved={(out) => data.setData({ ...data.data!, sites: out.sites })} />
    </div>
  );
}
