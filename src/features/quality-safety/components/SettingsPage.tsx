'use client';

import React from 'react';
import { Copy, Plus, RotateCcw, Save, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, PageHead } from '@/features/performance/components/ui';
import { SiteLayoutEditor } from '@/features/site-layout/components/SiteLayoutEditor';
import { PartiesTab } from '@/features/bms/components/PartiesTab';
import { ChecklistsTab } from '@/features/bms/components/settings/ChecklistsTab';
import { ConcreteTab } from '@/features/bms/components/settings/ConcreteTab';
import { MaterialsTab } from '@/features/bms/components/settings/MaterialsTab';
import { RegistersTab } from '@/features/bms/components/settings/RegistersTab';
import { DprTab } from '@/features/bms/components/settings/DprTab';
import { settings as dprSettings } from '@/features/bms/api/dpr.api';
import { registerSettings } from '@/features/bms/api/safety.api';
import { storeSettings } from '@/features/bms/api/materials.api';
import { SiteWorkSetup } from '@/features/bms/components/settings/SiteWorkSetup';
import { WorkflowsTab } from '@/features/bms/components/settings/WorkflowsTab';
import { useBmsParts } from '@/features/bms/hooks/useBmsParts';
import * as api from '../api/qs.api';
import { leaderboardSettings } from '../api/leaderboard.api';
import { PRIORITY_LABEL, PRIORITIES,
  ALWAYS_ON, formFieldsOf, GPS_OPTIONS, KIND, KINDS, LIST_FIELD, LIST_NAMES, MEDIA_MAX_FILES, NEVER_REQUIRED, OPEN_PICK, PART_LIST, PART_OF, PARTS,
} from '../constants/qs.constants';
import { useQsAccess } from '../hooks/useQsBase';
import { forgetLocationNames } from '../hooks/useLocationNames';
import { rememberQsSettings, useQsSettings } from '../hooks/useQsSettings';
import type { QsFieldKey, QsDebitLists, QsForm, QsFormBody, QsFormField, QsGps, QsKind, QsLevel, QsListName, QsPart, QsPriority, QsSettings, QsSites, QsSubtypes, Ref } from '../types/qs.types';
import { fieldLabel, firstSiteOf, formErrors, siteFilterOptions } from '../utils/qs.utils';
import { ApprovalLevels, conditionsOf, levelsBody } from './ApprovalLevels';
import { LeaderboardTab } from './LeaderboardTab';
import { Field, inputCls, PersonPicker } from './parts';

/** Site setup (towers, slabs, pours, areas), parties (the other companies), inspection checklists and workflows, then one tab per BMS part. */
type Tab = 'site' | 'parties' | 'checklists' | 'workflows' | 'concrete' | 'materials' | 'registers' | 'dpr' | 'leaderboard' | QsPart;
/** Inside Site setup: the layout, or the work (workflows) and approval levels of inspections at the site. */
type SiteView = 'layout' | 'work';
/** Inside a part: its forms and lists (org-wide), or its people and approval levels per site. */
type PartView = 'forms' | 'defaults';

// ---------- form ----------

const LIST_HINT: Record<QsListName, string> = {
  category: 'People pick one of these.', face: 'People must pick one of these.', severity: 'People must pick one of these.',
  work: 'Suggestions: people can also type their own.', action: 'Suggestions: people can also type their own.',
};

/** How a new record's due date is filled in: people pick it, the same days for all, or days for each priority. */
type DueMode = 'pick' | 'same' | 'priority';
/** Days shown when "By priority" is first picked. */
const DUE_BY: Record<QsPriority, string> = { low: '15', medium: '7', high: '3', critical: '1' };
const badDays = (v: string) => { const n = Number(v); return v.trim() === '' || !Number.isInteger(n) || n < 0 || n > 365; };

/** The form as the editor holds it: numbers as typed. */
type Draft = { fields: QsForm['fields']; media: Omit<QsForm['media'], 'max_files' | 'video_seconds' | 'video_mb'>; maxFiles: string; dueMode: DueMode; dueDays: string; dueBy: Record<QsPriority, string>; gps: QsGps; directClose: boolean; debitLists: QsDebitLists | null };
const toDraft = (f: QsForm): Draft => ({
  fields: JSON.parse(JSON.stringify(f.fields)),
  media: { video: f.media.video, camera_only: f.media.camera_only, issue_required: f.media.issue_required, response_required: f.media.response_required },
  maxFiles: String(f.media.max_files),
  dueMode: f.due_by_priority ? 'priority' : f.due_days === null ? 'pick' : 'same', dueDays: f.due_days === null ? '7' : String(f.due_days),
  dueBy: f.due_by_priority ? (Object.fromEntries(PRIORITIES.map((p) => [p, String(f.due_by_priority![p])])) as Record<QsPriority, string>) : { ...DUE_BY },
  gps: f.gps === 'required' ? 'required' : 'record',
  directClose: Boolean(f.direct_close), debitLists: f.debit_lists ? { ...f.debit_lists } : null,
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
  // The fields this kind's form has (Debit only on Safety kinds; an older server may not send it yet).
  const keys = formFieldsOf(kind).filter((k) => d.fields[k] && shipped.fields[k]);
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

  // Days by priority need the priority field; without it the same days (medium) go to all.
  const priorityOn = d.fields.priority?.on;
  const dueMode: DueMode = d.dueMode === 'priority' && !priorityOn ? 'same' : d.dueMode;

  const check = () => {
    const e: Record<string, string> = {};
    for (const k of keys) if ((d.fields[k].label || '').trim().length > 40) e[`fields.${k}.label`] = 'At most 40 characters';
    const max = Number(d.maxFiles);
    if (!Number.isInteger(max) || max < 1 || max > MEDIA_MAX_FILES) e['media.max_files'] = `1 to ${MEDIA_MAX_FILES}`;
    if (dueMode === 'same' && badDays(d.dueDays)) e.due_days = '0 to 365 days';
    if (dueMode === 'priority') for (const p of PRIORITIES) if (badDays(d.dueBy[p])) e[`due_by_priority.${p}`] = '0 to 365 days';
    return e;
  };

  const save = async () => {
    setGeneral('');
    const local = check();
    setErrors(local);
    if (Object.keys(local).length) return;
    const body: QsFormBody = {
      fields: Object.fromEntries(keys.map((k) => [k, { on: d.fields[k].on, required: k === 'debit' ? false : d.fields[k].required, label: (d.fields[k].label || '').trim() || null }])),
      media: { ...d.media, max_files: Number(d.maxFiles) },
      due_days: dueMode === 'pick' ? null : Number(dueMode === 'priority' ? d.dueBy.medium : d.dueDays),
      due_by_priority: dueMode === 'priority' ? (Object.fromEntries(PRIORITIES.map((p) => [p, Number(d.dueBy[p])])) as Record<QsPriority, number>) : null,
      gps: d.gps,
      direct_close: d.directClose,
      ...(d.debitLists ? { debit_lists: d.debitLists } : {}),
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
            {keys.map((k) => {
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
                      : <p className="mt-0.5 text-[11px] text-fg-muted">Built-in name: {shipped.fields[k].label}{fixed ? ' · always on' : ''}{noReq ? (k === 'costs' ? ' · entered with the fix, never required' : k === 'debit' ? ' · fine a labour contractor or its labourers; added only when someone is fined' : ' · always has a value, never required') : ''}{k === 'subcategory' ? ' · shown once a type is picked' : ''}</p>}
                  </div>
                  <div className="flex flex-col items-center gap-1 pt-2">
                    <span className="text-[10px] font-semibold uppercase text-fg-muted sm:hidden">On</span>
                    <Switch checked={f.on} onChange={(v) => setField(k, { on: v })} disabled={fixed} label={`${shipped.fields[k].label} on`} />
                  </div>
                  {k === 'debit' ? <div aria-hidden="true" /> : (
                    <div className="flex flex-col items-center gap-1 pt-2">
                      <span className="text-[10px] font-semibold uppercase text-fg-muted sm:hidden">Required</span>
                      <Switch checked={f.required} onChange={(v) => setField(k, { required: v })} disabled={noReq || !f.on} label={`${shipped.fields[k].label} required`} />
                    </div>
                  )}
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
            <Toggle label="Photo required on raise" hint="At least one photo (or video) of the issue." checked={d.media.issue_required} onChange={(v) => setMedia({ issue_required: v })} />
            <Toggle label="Photo required on response" hint="At least one photo (or video) of the work done." checked={d.media.response_required} onChange={(v) => setMedia({ response_required: v })} />
          </div>
        </div>

        <div className="space-y-3 border-t border-line pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Due date</p>
          <SegmentedControl<DueMode> fitText value={dueMode} onChange={(v) => { setD((cur) => ({ ...cur, dueMode: v })); drop('due_days', ...PRIORITIES.map((p) => `due_by_priority.${p}`)); }}
            options={[{ value: 'pick', label: 'Custom: people pick' }, { value: 'same', label: 'Same days for all' }, ...(priorityOn ? [{ value: 'priority' as const, label: 'By priority' }] : [])]} />
          {dueMode === 'same' && (
            <Field label="Days after the issue date" error={errors.due_days}>
              <input type="number" min={0} max={365} step={1} value={d.dueDays} aria-label="Default due days" aria-invalid={Boolean(errors.due_days)}
                onChange={(e) => { setD((cur) => ({ ...cur, dueDays: e.target.value })); drop('due_days'); }} className={cx(inputCls(errors.due_days), 'sm:max-w-[8rem]')} />
            </Field>
          )}
          {dueMode === 'priority' && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {PRIORITIES.map((p) => (
                <Field key={p} label={`${PRIORITY_LABEL[p]} (days)`} error={errors[`due_by_priority.${p}`]}>
                  <input type="number" min={0} max={365} step={1} value={d.dueBy[p]} aria-label={`${PRIORITY_LABEL[p]} priority due days`} aria-invalid={Boolean(errors[`due_by_priority.${p}`])}
                    onChange={(e) => { setD((cur) => ({ ...cur, dueBy: { ...cur.dueBy, [p]: e.target.value } })); drop(`due_by_priority.${p}`); }} className={inputCls(errors[`due_by_priority.${p}`])} />
                </Field>
              ))}
            </div>
          )}
          <p className="text-[11px] text-fg-muted">
            {dueMode === 'pick' ? 'Nothing is filled in: whoever raises it picks the due date.' : dueMode === 'priority' ? 'The due date fills in from the priority picked, counted from the issue date. 0 is the same day. People can still change it.' : 'The due date fills in by itself. People can still change it.'}
            {!priorityOn && ' Turn the Priority field on to set days for each priority.'}
          </p>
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
          <Toggle label="Approvers can fix and close" hint="The site’s approvers and the part’s managers can add the work and close a record in one step, or close one waiting for approval without its remaining levels. A reason is required; the timeline and the dashboard show it as closed directly. Never the person it is assigned to."
            checked={d.directClose} onChange={(v) => setD((cur) => ({ ...cur, directClose: v }))} />
        </div>

        {d.debitLists && (
          <div className="space-y-3 border-t border-line pt-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Debit</p>
            <Toggle label="Show contractor list" hint="Off: the list stays hidden. People type a contractor's name and only matching names are suggested."
              checked={d.debitLists.contractors} onChange={(v) => setD((cur) => ({ ...cur, debitLists: cur.debitLists && { ...cur.debitLists, contractors: v } }))} />
            <Toggle label="Show labour list" hint="Off: the list stays hidden. People type a labourer's name and only matching names are suggested."
              checked={d.debitLists.labourers} onChange={(v) => setD((cur) => ({ ...cur, debitLists: cur.debitLists && { ...cur.debitLists, labourers: v } }))} />
            <p className="text-[11px] text-fg-muted">Same for every Safety form. The final approver decides Debit or Park.</p>
          </div>
        )}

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

/** A kind's sub-types, per type: chips to remove, a box to add (Enter). Saved together; "Reset" goes back to the built-in sub-types. */
function SubtypesEditor({ kind, title, typeTitle, off, types, value, onSaved, confirm }: {
  kind: QsKind; title: string; typeTitle: string; off: boolean; types: string[]; value: QsSubtypes; onSaved: (s: QsSettings) => void; confirm: (c: ConfirmState) => void;
}) {
  const [map, setMap] = React.useState<QsSubtypes>(value);
  const [texts, setTexts] = React.useState<Record<string, string>>({});
  const [errs, setErrs] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  // Reset only when the saved sub-types change, not when another list or the form is saved.
  const savedKey = JSON.stringify(value);
  React.useEffect(() => { setMap(JSON.parse(savedKey) as QsSubtypes); setErrs({}); setError(''); }, [savedKey]);
  // Types with no sub-types are not stored.
  const kept = (m: QsSubtypes) => Object.fromEntries(Object.entries(m).filter(([, v]) => v.length));
  const next = kept(map);
  const dirty = JSON.stringify(next) !== JSON.stringify(kept(JSON.parse(savedKey) as QsSubtypes));
  // The kind's types first, then types that only have saved sub-types (no longer in the type list).
  const rows = [...types, ...Object.keys(map).filter((t) => !types.some((x) => x.toLowerCase() === t.toLowerCase()))];
  const total = Object.values(next).reduce((n, v) => n + v.length, 0);

  const add = (type: string) => {
    const v = (texts[type] || '').trim();
    if (!v) return;
    const list = map[type] || [];
    if (list.some((x) => x.toLowerCase() === v.toLowerCase())) { setErrs((e) => ({ ...e, [type]: 'Already in the list' })); return; }
    setMap({ ...map, [type]: [...list, v] });
    setTexts((t) => ({ ...t, [type]: '' }));
    setErrs((e) => ({ ...e, [type]: '' }));
    setError('');
  };
  const remove = (type: string, name: string) => setMap({ ...map, [type]: (map[type] || []).filter((x) => x !== name) });
  const save = async (subtypes: QsSubtypes, ok: string) => {
    setBusy(true);
    setError('');
    try { onSaved(await api.saveSubtypes(kind, subtypes)); showSuccess(ok); } catch (e) { const f = formErrors(e); setError(Object.values(f.fields)[0] || f.general || messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-fg sm:text-[13px]">{title} <span className="font-normal text-fg-muted">· {total}</span>{off && <span className="ml-1.5 rounded-full border border-line px-1.5 py-0.5 text-[10px] font-semibold text-fg-muted">Not on the form</span>}</p>
          <p className="text-[11px] text-fg-muted">Suggestions under each {typeTitle.toLowerCase()}: people can also type their own. Used to find issues that keep coming back.</p>
        </div>
        <div className="flex gap-1.5">
          <Btn size="sm" variant="ghost" icon={RotateCcw} disabled={busy} onClick={() => confirm({ title: `Reset ${title.toLowerCase()}?`, cta: 'Reset', body: 'Every sub-type goes back to the built-in names. Records already raised keep what they have.', run: () => save({}, 'Sub-types reset to defaults') })}>Reset to defaults</Btn>
          <Btn size="sm" icon={Save} loading={busy} disabled={!dirty || !total} onClick={() => void save(next, 'Sub-types saved')}>Save</Btn>
        </div>
      </div>
      {!rows.length && <p className="text-xs text-fg-muted">Add a {typeTitle.toLowerCase()} first.</p>}
      <ul className="divide-y divide-line/60 rounded-lg border border-line">
        {rows.map((type) => {
          const list = map[type] || [];
          const err = errs[type];
          const gone = !types.some((x) => x.toLowerCase() === type.toLowerCase());
          return (
            <li key={type} className="grid gap-2 p-2.5 sm:grid-cols-[10rem_1fr] sm:items-start">
              <p className="pt-1 text-xs font-semibold text-fg">{type}{gone && <span className="block text-[10px] font-normal text-fg-muted">Not in the {typeTitle.toLowerCase()} list</span>}</p>
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap gap-1.5">
                  {list.map((x) => (
                    <span key={x} className="inline-flex items-center gap-1 rounded-full border border-line bg-bg-subtle py-0.5 pl-2.5 pr-1 text-xs font-medium text-fg">
                      {x}
                      <button type="button" aria-label={`Remove ${x} from ${type}`} onClick={() => remove(type, x)} className="rounded-full p-0.5 text-fg-muted hover:text-fg"><X className="h-3 w-3" /></button>
                    </span>
                  ))}
                  {!list.length && <span className="text-[11px] text-fg-muted">None</span>}
                </div>
                <div className="flex gap-2 sm:max-w-sm">
                  <input value={texts[type] || ''} maxLength={80} onChange={(e) => { setTexts((t) => ({ ...t, [type]: e.target.value })); if (err) setErrs((x) => ({ ...x, [type]: '' })); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(type); } }}
                    placeholder="Add a sub-type" aria-label={`Add sub-type to ${type}`} aria-invalid={Boolean(err)} className={`${inputCls(err)} h-8`} />
                  <Btn size="sm" variant="secondary" icon={Plus} onClick={() => add(type)}>Add</Btn>
                </div>
                {err && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{err}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {!total && rows.length > 0 && <p className="text-xs text-fg-muted">Empty: add at least one sub-type, or reset to the defaults.</p>}
      {error && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{error}</p>}
    </div>
  );
}

/** Per kind of the part: its form, then its lists (type, work, action, internal / external, severity). */
function FormsTab({ kinds }: { kinds: QsKind[] }) {
  const settings = useQsSettings();
  const [kind, setKind] = React.useState<QsKind>(kinds[0]);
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
      {kinds.length > 1 && <SegmentedControl<QsKind> fitText value={kind} onChange={setKind} options={kinds.map((k) => ({ value: k, label: KIND[k].one }))} />}
      <FormEditor key={kind} kind={kind} form={form} shipped={data.defaults[kind]} onSaved={rememberQsSettings} />
      <Card title="Lists" note="the choices people pick from when they raise one">
        <div className="space-y-5">
          {LIST_NAMES.map((n) => (
            <React.Fragment key={`${kind}-${n}`}>
              <ListEditor kind={kind} name={n} title={fieldLabel(form, LIST_FIELD[n])} hint={LIST_HINT[n]} off={!form.fields[LIST_FIELD[n]].on}
                value={data.lists[kind][n] || []} onSaved={rememberQsSettings} confirm={setConfirm} />
              {n === 'category' && (
                <SubtypesEditor key={`${kind}-subcategory`} kind={kind} title={fieldLabel(form, 'subcategory')} typeTitle={fieldLabel(form, 'category')}
                  off={!form.fields.subcategory?.on || !form.fields.category.on} types={data.lists[kind].category || []} value={data.lists[kind].subcategory || {}}
                  onSaved={rememberQsSettings} confirm={setConfirm} />
              )}
            </React.Fragment>
          ))}
        </div>
      </Card>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}

// ---------- site defaults ----------

type People = Partial<Record<QsKind, { assignee: Ref | null }>>;
type Levels = Partial<Record<QsKind, QsLevel[]>>;

type CopySites = 'this' | 'all' | 'pick';

/**
 * Copies one kind's saved levels at this site to other kinds (Quality and Safety alike, those the person manages) and to
 * this site, every site, or picked sites. The levels already set there are replaced; the default assignee is not copied.
 */
function CopyLevelsDialog({ kind, siteId, sites, onClose, onCopied }: {
  kind: QsKind; siteId: number; sites: QsSites['sites']; onClose: () => void; onCopied: () => void;
}) {
  const access = useQsAccess();
  const kinds = KINDS.filter((k) => access.manage[PART_OF[k]]);
  const [to, setTo] = React.useState<QsKind[]>(kinds.filter((k) => k !== kind));
  const [where, setWhere] = React.useState<CopySites>('this');
  const [picked, setPicked] = React.useState<number[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState('');
  const others = sites.filter((s) => s.id !== siteId);
  const toKinds = where === 'this' ? to.filter((k) => k !== kind) : to;
  const ready = toKinds.length > 0 && (where !== 'pick' || picked.length > 0);
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const copy = async () => {
    setBusy(true); setFailed('');
    try {
      const r = await api.copyLevels({ from_site_id: siteId, from_kind: kind, to_kinds: toKinds, to_site_ids: where === 'all' ? 'all' : where === 'pick' ? picked : [siteId] });
      showSuccess(`Approval levels copied to ${r.copied} ${r.copied === 1 ? 'place' : 'places'}${r.dropped_conditions ? ` · ${r.dropped_conditions} condition${r.dropped_conditions === 1 ? '' : 's'} left out where the form does not use it` : ''}`);
      onCopied();
    } catch (e) { setFailed(messageOf(e)); } finally { setBusy(false); }
  };
  const radio = (v: CopySites, label: string) => (
    <label className="flex items-center gap-2 text-sm text-fg">
      <input type="radio" name="copy-sites" checked={where === v} onChange={() => setWhere(v)} className="h-4 w-4 accent-[var(--tt-primary)]" />{label}
    </label>
  );
  return (
    <Dialog open onClose={onClose} title={`Copy ${KIND[kind].one} approval levels`}
      footer={(
        <div className="flex items-center justify-end gap-2">
          <Btn variant="secondary" disabled={busy} onClick={onClose}>Cancel</Btn>
          <Btn icon={Copy} loading={busy} disabled={!ready} onClick={copy}>Copy levels</Btn>
        </div>
      )}>
      <div className="space-y-4">
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg">To these types</p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {kinds.map((k) => (
              <label key={k} className="flex items-center gap-2 text-sm text-fg">
                <input type="checkbox" checked={to.includes(k)} onChange={() => setTo((l) => toggle(l, k))} className="h-4 w-4 accent-[var(--tt-primary)]" />
                {KIND[k].title}{k === kind && <span className="text-xs text-fg-muted">(this one)</span>}
              </label>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg">At these sites</p>
          <div className="space-y-1.5">
            {radio('this', 'This site only')}
            {others.length > 0 && radio('all', `Every site (${sites.length})`)}
            {others.length > 0 && radio('pick', 'Pick sites')}
          </div>
          {where === 'pick' && (
            <div className="mt-2 max-h-48 space-y-1.5 overflow-auto rounded-lg border border-line p-2">
              {sites.map((s) => (
                <label key={s.id} className="flex items-center gap-2 text-sm text-fg">
                  <input type="checkbox" checked={picked.includes(s.id)} onChange={() => setPicked((l) => toggle(l, s.id))} className="h-4 w-4 accent-[var(--tt-primary)]" />
                  <span className="truncate">{s.name}{s.code ? ` (${s.code})` : ''}</span>{s.id === siteId && <span className="text-xs text-fg-muted">(this site)</span>}
                </label>
              ))}
            </div>
          )}
        </div>
        <p className="text-xs text-fg-muted">The levels already set there are replaced. Site in-charge and site roles follow each site; named people are copied as they are. A cost or severity condition is left out where that type&rsquo;s form does not use it. The default assignee is not copied.</p>
        {failed && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{failed}</p>}
      </div>
    </Dialog>
  );
}

/** One site's default assignee and approval levels for the part's kinds; saving sends only those kinds. */
function DefaultsEditor({ siteId, kinds, sites }: { siteId: number; kinds: QsKind[]; sites: QsSites['sites'] }) {
  const { data, loading, error, setData } = useAsync(() => api.siteSettings(siteId), [siteId]);
  const [copying, setCopying] = React.useState<QsKind | null>(null);
  // Each kind's form and severity list decide which level conditions (cost, severity) can be set.
  const forms = useQsSettings().data;
  const use = (k: QsKind) => conditionsOf(forms?.forms[k], forms?.lists[k].severity);
  const [people, setPeople] = React.useState<People>({});
  const [levels, setLevels] = React.useState<Levels>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (!data) return;
    setPeople(Object.fromEntries(kinds.map((k) => [k, { assignee: data.people[k]?.assignee ?? null }])));
    setLevels(Object.fromEntries(kinds.map((k) => [k, data.approvals[k]?.levels || []])));
    setErrors({}); setGeneral('');
  }, [data, kinds]);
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
        people: Object.fromEntries(kinds.map((k) => [k, { assignee_id: people[k]?.assignee?.id ?? null }])),
        approvals: Object.fromEntries(kinds.map((k) => [k, { levels: levelsBody(levels[k] || [], forms ? use(k) : undefined) }])),
      };
      setData(await api.saveSiteSettings(siteId, body));
      showSuccess('Site defaults saved');
    } catch (e) { const f = formErrors(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };

  if (loading && !data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={3} columns={3} /></div>;
  if (error || !data) return <p className="text-sm text-[var(--tt-danger)]">{error || 'Could not load the site'}</p>;
  const err = (k: QsKind) => errors[`people.${k}.assignee_id`] || errors[`people.${k}.assignee`];
  const unsaved = (k: QsKind) => JSON.stringify(levels[k] || []) !== JSON.stringify(data.approvals[k]?.levels || []);
  return (
    <Card title={data.site.name} note="who each record goes to at this site, and the levels that approve the work">
      <div className="space-y-4">
        {kinds.map((k) => (
          <div key={k} className="grid gap-3 border-b border-line/60 pb-4 last:border-0 last:pb-0 sm:grid-cols-[10rem_1fr] sm:items-start">
            <p className="pt-2 text-xs font-semibold text-fg sm:text-[13px]">{KIND[k].title}</p>
            <div className="sm:max-w-md">
              <Field label="Assigned to" error={err(k)}>
                <PersonPicker ariaLabel={`${KIND[k].one} assignee`} siteId={siteId} value={people[k]?.assignee ?? null} error={err(k)} onChange={(v) => setAssignee(k, v)} placeholder={OPEN_PICK} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <ApprovalLevels kind={k} siteId={siteId} levels={levels[k] || []} roles={data.roles || []} errors={errors} onChange={(v) => setKindLevels(k, v)}
                form={forms?.forms[k] ?? null} severityList={forms?.lists[k].severity ?? []} />
              <div className="mt-2 flex items-center gap-2">
                <Btn size="sm" variant="secondary" icon={Copy} disabled={unsaved(k)} onClick={() => setCopying(k)}>Copy to other types or sites</Btn>
                {unsaved(k) && <span className="text-xs text-fg-muted">Save first: copying uses the saved levels</span>}
              </div>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          <Btn icon={Save} loading={busy} onClick={save}>Save site defaults</Btn>
        </div>
      </div>
      {copying && (
        <CopyLevelsDialog kind={copying} siteId={siteId} sites={sites} onClose={() => setCopying(null)}
          onCopied={() => { setCopying(null); void api.siteSettings(siteId).then(setData).catch(() => undefined); }} />
      )}
    </Card>
  );
}

// ---------- page ----------

function SitePicker({ sites, value, onChange }: { sites: QsSites; value: number | null; onChange: (v: number) => void }) {
  return (
    <SearchableFilterDropdown label="Site" hideAll value={value} options={siteFilterOptions(sites)} onChange={(v) => v && onChange(v)} />
  );
}

/**
 * BMS settings. Site setup: each site's towers with their slabs and pours, and other areas, set once and used by DPR,
 * Quality, Safety and other site features. Parties: the other companies (customers, contractors, consultants, labs,
 * suppliers); everyone here sees them, BMS_SETUP changes them. Checklists and Workflows (inspections): everyone here sees
 * them, BMS_SETUP changes them; per site (Site setup › Work & approvals) the workflows it uses and its approval levels. Quality (NCR, snag) and Safety (safety observation): each part's forms and lists, and
 * per site who records go to and the levels that approve them. A tab shows only for those who manage it.
 */
export function BmsSettingsPage() {
  const access = useQsAccess();
  // Each BMS part beyond Quality and Safety has its own feature: its tabs show (and load) only when the organization has it.
  const parts = useBmsParts();
  // Materials and store rules: BMS setup only (the store settings answer says who that is).
  const store = useAsync(() => storeSettings(), [], parts.store);
  // Registers (permit types, toolbox topics, document types): BMS setup only. Used by permits and by documents.
  const registersOn = parts.permits || parts.documents;
  const registers = useAsync(() => registerSettings(), [], registersOn);
  // Daily report (sections, photos, reminder, pick lists, sites on it): BMS setup only.
  const dpr = useAsync(() => dprSettings(), [], parts.dpr);
  // Leaderboard (on or off, who sees it, weekly targets): BMS setup, or managers of both parts; the answer says who.
  const board = useAsync(leaderboardSettings, []);
  const tabs: { value: Tab; label: string }[] = [
    { value: 'site', label: 'Site setup' },
    { value: 'parties', label: 'Parties' },
    ...(parts.inspections ? [{ value: 'checklists' as Tab, label: 'Checklists' }, { value: 'workflows' as Tab, label: 'Workflows' }] : []),
    ...(parts.concrete ? [{ value: 'concrete' as Tab, label: 'Concrete' }] : []),
    ...(parts.store && store.data?.can.setup ? [{ value: 'materials' as Tab, label: 'Materials' }] : []),
    ...(registersOn && registers.data?.can.setup ? [{ value: 'registers' as Tab, label: 'Registers' }] : []),
    ...(parts.dpr && dpr.data?.can.setup ? [{ value: 'dpr' as Tab, label: 'Daily report' }] : []),
    ...PART_LIST.filter((p) => access.manage[p]).map((p) => ({ value: p as Tab, label: PARTS[p].title })),
    ...(board.data?.can.manage ? [{ value: 'leaderboard' as Tab, label: 'Leaderboard' }] : []),
  ];
  const [picked, setTab] = React.useState<Tab>('site');
  const [view, setView] = React.useState<PartView>('forms');
  const [pickedSiteView, setSiteView] = React.useState<SiteView>('layout');
  // A tab whose part is off (or not loaded yet) falls back to Site setup; site work (inspection workflows) needs inspections.
  const tab: Tab = tabs.some((t) => t.value === picked) ? picked : 'site';
  const siteView: SiteView = parts.inspections ? pickedSiteView : 'layout';
  const sites = useAsync(() => api.sites(), []);
  const [siteId, setSiteId] = React.useState<number | null>(null);
  React.useEffect(() => { if (sites.data && !siteId) setSiteId(firstSiteOf(sites.data) ?? sites.data.sites[0]?.id ?? null); }, [sites.data, siteId]);
  const part = tab === 'quality' || tab === 'safety' ? tab : null;
  const needsSite = tab === 'site' || (part !== null && view === 'defaults');

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="BMS settings" subtitle={parts.inspections ? 'Set up each site once, add the companies you work with, the checklists and workflows of inspections, then the forms and approvals of Quality and Safety' : 'Set up each site once, add the companies you work with, then the forms and approvals of Quality and Safety'}
        actions={(
          <>
            {needsSite && sites.data && sites.data.sites.length > 0 && <SitePicker sites={sites.data} value={siteId} onChange={setSiteId} />}
            {tabs.length > 1 && <SegmentedControl<Tab> fitText value={tab} onChange={setTab} options={tabs} />}
          </>
        )} />
      {part && (
        <SegmentedControl<PartView> fitText value={view} onChange={setView}
          options={[{ value: 'forms', label: 'Forms & lists' }, { value: 'defaults', label: 'Site people & approvals' }]} />
      )}
      {tab === 'site' && parts.inspections && (
        <SegmentedControl<SiteView> fitText value={siteView} onChange={setSiteView}
          options={[{ value: 'layout', label: 'Towers & pours' }, { value: 'work', label: 'Work & approvals' }]} />
      )}
      {tab === 'parties' && <PartiesTab />}
      {tab === 'checklists' && <ChecklistsTab />}
      {tab === 'workflows' && <WorkflowsTab />}
      {tab === 'concrete' && <ConcreteTab />}
      {tab === 'materials' && <MaterialsTab />}
      {tab === 'registers' && <RegistersTab />}
      {tab === 'dpr' && <DprTab />}
      {tab === 'leaderboard' && board.data && <LeaderboardTab saved={board.data.settings} onSaved={board.setData} />}
      {part && view === 'forms' && <FormsTab key={part} kinds={PARTS[part].kinds} />}
      {needsSite && (
        sites.error ? <p className="text-sm text-[var(--tt-danger)]">{sites.error}</p>
          : sites.loading && !sites.data ? <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={4} columns={3} /></div>
            : !siteId ? (
              <div className="rounded-xl border border-line bg-surface">
                <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No sites" description="Add a site first, then set it up here." />
              </div>
            ) : part ? <DefaultsEditor key={`${part}-${siteId}`} siteId={siteId} kinds={PARTS[part].kinds} sites={sites.data?.sites ?? []} />
              : siteView === 'work' ? <SiteWorkSetup key={siteId} siteId={siteId} />
                : <SiteLayoutEditor key={siteId} siteId={siteId} quickSetup onSaved={() => forgetLocationNames(siteId)} />
      )}
    </div>
  );
}
