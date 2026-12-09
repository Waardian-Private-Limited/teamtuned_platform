'use client';

import React from 'react';
import { Plus, RotateCcw, Save, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, PageHead } from '@/features/performance/components/ui';
import { SiteLayoutEditor } from '@/features/site-layout/components/SiteLayoutEditor';
import * as api from '../api/qs.api';
import {
  ALWAYS_ON, FORM_FIELDS, GPS_OPTIONS, KIND, KINDS, LIST_FIELD, LIST_NAMES, MEDIA_MAX_FILES, NEVER_REQUIRED, OPEN_PICK,
} from '../constants/qs.constants';
import { forgetLocationNames } from '../hooks/useLocationNames';
import { rememberQsSettings, useQsSettings } from '../hooks/useQsSettings';
import type { QsFieldKey, QsForm, QsFormBody, QsFormField, QsGps, QsKind, QsLevel, QsListName, QsSettings, QsSites, Ref } from '../types/qs.types';
import { fieldLabel, firstSiteOf, formErrors, siteFilterOptions } from '../utils/qs.utils';
import { ApprovalLevels, conditionsOf, levelsBody } from './ApprovalLevels';
import { Field, inputCls, PersonPicker } from './parts';

type Tab = 'forms' | 'defaults' | 'layout';

// ---------- form ----------

const LIST_HINT: Record<QsListName, string> = {
  category: 'People pick one of these.', face: 'People must pick one of these.', severity: 'People must pick one of these.',
  work: 'Suggestions: people can also type their own.', action: 'Suggestions: people can also type their own.',
};

/** The form as the editor holds it: numbers as typed. */
type Draft = { fields: QsForm['fields']; media: Omit<QsForm['media'], 'max_files' | 'video_seconds' | 'video_mb'>; maxFiles: string; dueDays: string; gps: QsGps; directClose: boolean };
const toDraft = (f: QsForm): Draft => ({
  fields: JSON.parse(JSON.stringify(f.fields)),
  media: { video: f.media.video, camera_only: f.media.camera_only, issue_required: f.media.issue_required, response_required: f.media.response_required },
  maxFiles: String(f.media.max_files), dueDays: f.due_days === null ? '' : String(f.due_days), gps: f.gps === 'required' ? 'required' : 'record',
  directClose: Boolean(f.direct_close),
});
const sameDraft = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b);

function Toggle({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
      <div>
        <p className="text-xs font-semibold text-fg sm:text-[13px]">{label}</p>
        {hint && <p className="text-[11px] text-fg-muted">{hint}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </div>
  );
}

/**
 * One kind's form: each field on or off, required or not, and its name; photo and video rules; the default due date.
 * Saved as a whole; "Reset to default" fills in the form as shipped (save to keep it).
 */
function FormEditor({ kind, form, shipped, onSaved }: { kind: QsKind; form: QsForm; shipped: QsForm; onSaved: (s: QsSettings) => void }) {
  const [d, setD] = React.useState<Draft>(() => toDraft(form));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  // Reset only when the saved form itself changes (saving a list sends every setting back as a new object).
  const savedKey = JSON.stringify(form);
  React.useEffect(() => { setD(toDraft(JSON.parse(savedKey) as QsForm)); setErrors({}); setGeneral(''); }, [savedKey]);
  const dirty = !sameDraft(d, toDraft(form));
  const drop = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));

  const setField = (k: QsFieldKey, patch: Partial<QsFormField>) => {
    setD((cur) => {
      const next = { ...cur.fields[k], ...patch };
      if (!next.on) next.required = false;
      return { ...cur, fields: { ...cur.fields, [k]: next } };
    });
    drop(`fields.${k}.label`, `fields.${k}`);
  };
  const setMedia = (patch: Partial<Draft['media']>) => setD((cur) => ({ ...cur, media: { ...cur.media, ...patch } }));

  const check = () => {
    const e: Record<string, string> = {};
    for (const k of FORM_FIELDS) if ((d.fields[k].label || '').trim().length > 40) e[`fields.${k}.label`] = 'At most 40 characters';
    const max = Number(d.maxFiles);
    if (!Number.isInteger(max) || max < 1 || max > MEDIA_MAX_FILES) e['media.max_files'] = `1 to ${MEDIA_MAX_FILES}`;
    if (d.dueDays.trim() !== '') {
      const n = Number(d.dueDays);
      if (!Number.isInteger(n) || n < 0 || n > 365) e.due_days = '0 to 365 days';
    }
    return e;
  };

  const save = async () => {
    setGeneral('');
    const local = check();
    setErrors(local);
    if (Object.keys(local).length) return;
    const body: QsFormBody = {
      fields: Object.fromEntries(FORM_FIELDS.map((k) => [k, { on: d.fields[k].on, required: d.fields[k].required, label: (d.fields[k].label || '').trim() || null }])),
      media: { ...d.media, max_files: Number(d.maxFiles) },
      due_days: d.dueDays.trim() === '' ? null : Number(d.dueDays),
      gps: d.gps,
      direct_close: d.directClose,
    };
    setBusy(true);
    try { onSaved(await api.saveForm(kind, body)); showSuccess(`${KIND[kind].one} form saved`); } catch (e) { const f = formErrors(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };

  return (
    <Card title="Form" note="what the raise form asks for this kind, and what the fix needs"
      right={<Btn size="sm" variant="ghost" icon={RotateCcw} disabled={busy} onClick={() => { setD(toDraft(shipped)); setErrors({}); }}>Reset to default</Btn>}>
      <div className="space-y-5">
        <div>
          <div className="hidden grid-cols-[1fr_4.5rem_4.5rem] gap-3 border-b border-line pb-2 text-[11px] font-semibold uppercase tracking-wider text-fg-muted sm:grid">
            <span>Field name</span><span className="text-center">On</span><span className="text-center">Required</span>
          </div>
          <ul className="divide-y divide-line/60">
            {FORM_FIELDS.map((k) => {
              const f = d.fields[k];
              const err = errors[`fields.${k}.label`] || errors[`fields.${k}`];
              const fixed = ALWAYS_ON.includes(k);
              const noReq = NEVER_REQUIRED.includes(k);
              return (
                <li key={k} className="grid grid-cols-[1fr_auto_auto] items-start gap-3 py-2.5 sm:grid-cols-[1fr_4.5rem_4.5rem]">
                  <div className="min-w-0">
                    <input value={f.label || ''} maxLength={60} placeholder={shipped.fields[k].label} aria-label={`${shipped.fields[k].label} name`} aria-invalid={Boolean(err)}
                      onChange={(e) => setField(k, { label: e.target.value })} className={cx(inputCls(err), 'h-9', !f.on && 'text-fg-muted')} />
                    {err ? <p role="alert" className="mt-1 text-xs font-medium text-[var(--tt-danger)]">{err}</p>
                      : <p className="mt-0.5 text-[11px] text-fg-muted">Built-in name: {shipped.fields[k].label}{fixed ? ' · always on' : ''}{noReq ? ' · entered with the fix, never required' : ''}</p>}
                  </div>
                  <div className="flex flex-col items-center gap-1 pt-2">
                    <span className="text-[10px] font-semibold uppercase text-fg-muted sm:hidden">On</span>
                    <Switch checked={f.on} onChange={(v) => setField(k, { on: v })} disabled={fixed} label={`${shipped.fields[k].label} on`} />
                  </div>
                  <div className="flex flex-col items-center gap-1 pt-2">
                    <span className="text-[10px] font-semibold uppercase text-fg-muted sm:hidden">Required</span>
                    <Switch checked={f.required} onChange={(v) => setField(k, { required: v })} disabled={noReq || !f.on} label={`${shipped.fields[k].label} required`} />
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-[11px] text-fg-muted">Issue, issue date and due date are always on the form, and issue and due date are always required.</p>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Photos and videos</p>
          <div className="flex flex-wrap gap-3">
            <SegmentedControl<'video' | 'photo'> fitText value={d.media.video ? 'video' : 'photo'} onChange={(v) => setMedia({ video: v === 'video' })}
              options={[{ value: 'video', label: 'Photos and videos' }, { value: 'photo', label: 'Photos only' }]} />
            <SegmentedControl<'camera' | 'any'> fitText value={d.media.camera_only ? 'camera' : 'any'} onChange={(v) => setMedia({ camera_only: v === 'camera' })}
              options={[{ value: 'camera', label: 'Live capture only' }, { value: 'any', label: 'Camera or gallery' }]} />
          </div>
          <p className="text-[11px] text-fg-muted">
            {d.media.video ? `Videos: MP4 or MOV, up to ${form.media.video_seconds} seconds and ${form.media.video_mb} MB each. ` : ''}
            {d.media.camera_only ? 'Live capture only: the app opens the camera for every photo or video (raise, fix, comment); the gallery is not offered. A phone browser opens the camera too; a computer still shows its file picker.' : 'People can take a photo or video, or pick one they already have.'}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Most files per issue, fix or comment" required error={errors['media.max_files']} hint={`1 to ${MEDIA_MAX_FILES}`}>
              <input type="number" min={1} max={MEDIA_MAX_FILES} step={1} value={d.maxFiles} aria-label="Most files" aria-invalid={Boolean(errors['media.max_files'])}
                onChange={(e) => { setD((cur) => ({ ...cur, maxFiles: e.target.value })); drop('media.max_files'); }} className={cx(inputCls(errors['media.max_files']), 'sm:max-w-[8rem]')} />
            </Field>
            <Field label="Default due date" error={errors.due_days} hint="Days after the issue date. Empty: no default, people pick it.">
              <div className="flex items-center gap-2">
                <input type="number" min={0} max={365} step={1} value={d.dueDays} placeholder="None" aria-label="Default due days" aria-invalid={Boolean(errors.due_days)}
                  onChange={(e) => { setD((cur) => ({ ...cur, dueDays: e.target.value })); drop('due_days'); }} className={cx(inputCls(errors.due_days), 'sm:max-w-[8rem]')} />
                <span className="text-xs text-fg-muted">days</span>
              </div>
            </Field>
            <Toggle label="Photo required on raise" hint="At least one photo (or video) of the issue." checked={d.media.issue_required} onChange={(v) => setMedia({ issue_required: v })} />
            <Toggle label="Photo required on response" hint="At least one photo (or video) of the work done." checked={d.media.response_required} onChange={(v) => setMedia({ response_required: v })} />
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Location</p>
          <div role="radiogroup" aria-label="Location" aria-invalid={Boolean(errors.gps)} className={cx('grid gap-2 sm:grid-cols-2', errors.gps && 'rounded-lg outline outline-1 outline-offset-4 outline-[var(--tt-danger)]')}>
            {GPS_OPTIONS.map((o) => (
              <button key={o.value} type="button" role="radio" aria-checked={d.gps === o.value} onClick={() => { setD((cur) => ({ ...cur, gps: o.value })); drop('gps'); }}
                className={cx('flex items-start gap-2.5 rounded-lg border p-3 text-left transition-colors', d.gps === o.value ? 'border-fg bg-bg-subtle' : 'border-line hover:bg-bg-subtle')}>
                <span className={cx('mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border', d.gps === o.value ? 'border-fg' : 'border-line-strong')}>
                  {d.gps === o.value && <span className="h-2 w-2 rounded-full bg-fg" />}
                </span>
                <span>
                  <span className="block text-xs font-semibold text-fg sm:text-[13px]">{o.label}</span>
                  <span className="block text-[11px] text-fg-muted">{o.hint}</span>
                </span>
              </button>
            ))}
          </div>
          {errors.gps ? <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors.gps}</p>
            : <p className="text-[11px] text-fg-muted">Every step (raise, edit, submit work, approve, send back, comment and the rest) keeps the phone’s place and time when it gives them. Steps from the Approvals inbox have no place.</p>}
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Fix &amp; close</p>
          <Toggle label="Approvers can fix and close" hint="The site’s approvers and Quality & Safety managers can add the work and close a record in one step, or close one waiting for approval without its remaining levels. A reason is required; the timeline and the dashboard show it as closed directly. Never the person it is assigned to."
            checked={d.directClose} onChange={(v) => setD((cur) => ({ ...cur, directClose: v }))} />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          {!general && Object.keys(errors).length > 0 && <p className="mr-auto text-xs font-medium text-[var(--tt-danger)]">Fix the fields marked in red.</p>}
          {dirty && <Btn variant="secondary" disabled={busy} onClick={() => { setD(toDraft(form)); setErrors({}); setGeneral(''); }}>Discard changes</Btn>}
          <Btn icon={Save} loading={busy} disabled={!dirty} onClick={save}>Save form</Btn>
        </div>
      </div>
    </Card>
  );
}

// ---------- lists ----------

/** One list as chips: remove with ×, add by typing and Enter. Saved on its own; "Reset" goes back to the built-in names. */
function ListEditor({ kind, name, title, hint, off, value, onSaved, confirm }: {
  kind: QsKind; name: QsListName; title: string; hint: string; off: boolean; value: string[]; onSaved: (s: QsSettings) => void; confirm: (c: ConfirmState) => void;
}) {
  const [items, setItems] = React.useState(value);
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  // Reset only when this list's saved names change, not when another list or the form is saved.
  const savedKey = JSON.stringify(value);
  React.useEffect(() => { setItems(JSON.parse(savedKey) as string[]); }, [savedKey]);
  const dirty = JSON.stringify(items) !== savedKey;

  const add = () => {
    const v = text.trim();
    if (!v) return;
    if (items.some((x) => x.toLowerCase() === v.toLowerCase())) { setError('Already in the list'); return; }
    setItems([...items, v]);
    setText('');
    setError('');
  };
  const save = async (names: string[], ok: string) => {
    setBusy(true);
    setError('');
    try { onSaved(await api.saveList(kind, name, names)); showSuccess(ok); } catch (e) { const f = formErrors(e); setError(Object.values(f.fields)[0] || f.general || messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-fg sm:text-[13px]">{title} <span className="font-normal text-fg-muted">· {items.length}</span>{off && <span className="ml-1.5 rounded-full border border-line px-1.5 py-0.5 text-[10px] font-semibold text-fg-muted">Not on the form</span>}</p>
          <p className="text-[11px] text-fg-muted">{hint}</p>
        </div>
        <div className="flex gap-1.5">
          <Btn size="sm" variant="ghost" icon={RotateCcw} disabled={busy} onClick={() => confirm({ title: `Reset ${title.toLowerCase()}?`, cta: 'Reset', body: 'The list goes back to the built-in names. Records already raised keep what they have.', run: () => save([], 'List reset to defaults') })}>Reset to defaults</Btn>
          <Btn size="sm" icon={Save} loading={busy} disabled={!dirty || !items.length} onClick={() => void save(items, 'List saved')}>Save</Btn>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((x) => (
          <span key={x} className="inline-flex items-center gap-1 rounded-full border border-line bg-bg-subtle py-0.5 pl-2.5 pr-1 text-xs font-medium text-fg">
            {x}
            <button type="button" aria-label={`Remove ${x}`} onClick={() => setItems(items.filter((y) => y !== x))} className="rounded-full p-0.5 text-fg-muted hover:text-fg"><X className="h-3 w-3" /></button>
          </span>
        ))}
        {!items.length && <span className="text-xs text-fg-muted">Empty: add at least one name, or reset to the defaults.</span>}
      </div>
      <div className="flex gap-2 sm:max-w-md">
        <input value={text} maxLength={120} onChange={(e) => { setText(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
          placeholder="Add a name" aria-label={`Add to ${title}`} aria-invalid={Boolean(error)} className={`${inputCls(error)} h-9`} />
        <Btn variant="secondary" icon={Plus} onClick={add}>Add</Btn>
      </div>
      {error && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{error}</p>}
    </div>
  );
}

/** Per kind: its form, then its lists (type, work, action, internal / external, severity). */
function FormsTab() {
  const settings = useQsSettings();
  const [kind, setKind] = React.useState<QsKind>('ncr');
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const data = settings.data;
  if (!data) {
    return settings.error
      ? <p className="text-sm text-[var(--tt-danger)]">{settings.error} <button type="button" onClick={settings.retry} className="underline">Retry</button></p>
      : <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={3} /></div>;
  }
  const form = data.forms[kind];
  return (
    <div className="space-y-3">
      <SegmentedControl<QsKind> fitText value={kind} onChange={setKind} options={KINDS.map((k) => ({ value: k, label: KIND[k].one }))} />
      <FormEditor key={kind} kind={kind} form={form} shipped={data.defaults[kind]} onSaved={rememberQsSettings} />
      <Card title="Lists" note="the choices people pick from when they raise one">
        <div className="space-y-5">
          {LIST_NAMES.map((n) => (
            <ListEditor key={`${kind}-${n}`} kind={kind} name={n} title={fieldLabel(form, LIST_FIELD[n])} hint={LIST_HINT[n]} off={!form.fields[LIST_FIELD[n]].on}
              value={data.lists[kind][n] || []} onSaved={rememberQsSettings} confirm={setConfirm} />
          ))}
        </div>
      </Card>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

// ---------- site defaults ----------

type People = Record<QsKind, { assignee: Ref | null }>;
const emptyPeople = (): People => ({ ncr: { assignee: null }, snag: { assignee: null }, safety: { assignee: null } });
type Levels = Record<QsKind, QsLevel[]>;
const emptyLevels = (): Levels => ({ ncr: [], snag: [], safety: [] });

function DefaultsEditor({ siteId }: { siteId: number }) {
  const { data, loading, error, setData } = useAsync(() => api.siteSettings(siteId), [siteId]);
  // Each kind's form and severity list decide which level conditions (cost, severity) can be set.
  const forms = useQsSettings().data;
  const use = (k: QsKind) => conditionsOf(forms?.forms[k], forms?.lists[k].severity);
  const [people, setPeople] = React.useState<People>(emptyPeople);
  const [levels, setLevels] = React.useState<Levels>(emptyLevels);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!data) return;
    setPeople({ ...emptyPeople(), ...data.people });
    setLevels(Object.fromEntries(KINDS.map((k) => [k, data.approvals?.[k]?.levels || []])) as Levels);
    setErrors({}); setGeneral('');
  }, [data]);
  const setKindLevels = (k: QsKind, v: QsLevel[]) => {
    setLevels((l) => ({ ...l, [k]: v }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith(`approvals.${k}.`))));
  };

  const setAssignee = (k: QsKind, v: Ref | null) => {
    setPeople((p) => ({ ...p, [k]: { assignee: v } }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith(`people.${k}.`))));
  };
  const save = async () => {
    setErrors({});
    setGeneral('');
    setBusy(true);
    try {
      const body = {
        people: Object.fromEntries(KINDS.map((k) => [k, { assignee_id: people[k].assignee?.id ?? null }])) as Record<QsKind, { assignee_id: number | null }>,
        approvals: Object.fromEntries(KINDS.map((k) => [k, { levels: levelsBody(levels[k], forms ? use(k) : undefined) }])) as Record<QsKind, { levels: ReturnType<typeof levelsBody> }>,
      };
      setData(await api.saveSiteSettings(siteId, body));
      showSuccess('Site defaults saved');
    } catch (e) { const f = formErrors(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };

  if (loading && !data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={3} columns={3} /></div>;
  if (error || !data) return <p className="text-sm text-[var(--tt-danger)]">{error || 'Could not load the site'}</p>;
  const err = (k: QsKind) => errors[`people.${k}.assignee_id`] || errors[`people.${k}.assignee`];
  return (
    <Card title={data.site.name} note="who each record goes to at this site, and the levels that approve the work">
      <div className="space-y-4">
        {KINDS.map((k) => (
          <div key={k} className="grid gap-3 border-b border-line/60 pb-4 last:border-0 last:pb-0 sm:grid-cols-[10rem_1fr] sm:items-start">
            <p className="pt-2 text-xs font-semibold text-fg sm:text-[13px]">{KIND[k].title}</p>
            <div className="sm:max-w-md">
              <Field label="Assigned to" error={err(k)}>
                <PersonPicker ariaLabel={`${KIND[k].one} assignee`} siteId={siteId} value={people[k].assignee} error={err(k)} onChange={(v) => setAssignee(k, v)} placeholder={OPEN_PICK} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <ApprovalLevels kind={k} siteId={siteId} levels={levels[k]} roles={data.roles || []} errors={errors} onChange={(v) => setKindLevels(k, v)}
                form={forms?.forms[k] ?? null} severityList={forms?.lists[k].severity ?? []} />
            </div>
          </div>
        ))}
        <div className="flex items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          <Btn icon={Save} loading={busy} onClick={save}>Save site defaults</Btn>
        </div>
      </div>
    </Card>
  );
}

// ---------- page ----------

function SitePicker({ sites, value, onChange }: { sites: QsSites; value: number | null; onChange: (v: number) => void }) {
  return (
    <SearchableFilterDropdown label="Site" hideAll value={value} options={siteFilterOptions(sites)} onChange={(v) => v && onChange(v)} />
  );
}

/** Each kind's form and lists, who each site's records go to by default and who approves them, and the site's towers, levels and pours. */
export function QsSettingsPage() {
  const [tab, setTab] = React.useState<Tab>('forms');
  const sites = useAsync(() => api.sites(), []);
  const [siteId, setSiteId] = React.useState<number | null>(null);
  React.useEffect(() => { if (sites.data && !siteId) setSiteId(firstSiteOf(sites.data) ?? sites.data.sites[0]?.id ?? null); }, [sites.data, siteId]);
  const needsSite = tab !== 'forms';

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Quality & Safety settings" subtitle="Forms and lists per kind, default people and approval levels per site, and site layout"
        actions={(
          <>
            {needsSite && sites.data && sites.data.sites.length > 0 && <SitePicker sites={sites.data} value={siteId} onChange={setSiteId} />}
            <SegmentedControl<Tab> fitText value={tab} onChange={setTab} options={[{ value: 'forms', label: 'Forms & lists' }, { value: 'defaults', label: 'Site defaults' }, { value: 'layout', label: 'Site layout' }]} />
          </>
        )} />
      {tab === 'forms' && <FormsTab />}
      {needsSite && (
        sites.error ? <p className="text-sm text-[var(--tt-danger)]">{sites.error}</p>
          : sites.loading && !sites.data ? <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={4} columns={3} /></div>
            : !siteId ? (
              <div className="rounded-xl border border-line bg-surface">
                <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No sites" description="Add a site first, then set its defaults and layout here." />
              </div>
            ) : tab === 'defaults' ? <DefaultsEditor key={siteId} siteId={siteId} />
              : <SiteLayoutEditor key={siteId} siteId={siteId} onSaved={() => forgetLocationNames(siteId)} />
      )}
    </div>
  );
}
