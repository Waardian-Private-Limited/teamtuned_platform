'use client';

import React from 'react';
import { MapPin } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { showSuccess } from '@/lib/toast';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { FormRenderer } from '@/features/data-collection/components/renderer/FormRenderer';
import { addDaysIso, newUuid, validate } from '@/features/data-collection/utils/schema';
import type { Errors, Values } from '@/features/data-collection/types/dc.types';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { KIND, KINDS, OPEN_PICK } from '../constants/qs.constants';
import { useStepPlace } from '../hooks/useStepPlace';
import type { QsCaseDetail, QsFace, QsIssueInput, QsKind, QsKindMeta, QsPhoto, QsSeverity, QsSites, Ref } from '../types/qs.types';
import { fieldLabel, firstSiteOf, formErrors, mediaError, mediaHint, siteGroups, siteName, toPhotos } from '../utils/qs.utils';
import { Choice, Field, inputCls, areaCls, ListText, PersonPicker, PhotoPicker, PlaceRow } from './parts';

const DUE_PRESETS = [{ days: 1, label: 'Tomorrow' }, { days: 3, label: '3 days' }, { days: 7, label: '1 week' }, { days: 15, label: '15 days' }];
const OTHER = -1;

interface Draft {
  locationId: string; level: string; zone: string; locationText: string;
  category: string; work: string; action: string; face: QsFace | null; severity: QsSeverity | null;
  agencyId: number | null; agencyName: string;
  assignee: Ref | null;
  issueDate: string; dueDate: string; issueText: string; photos: QsPhoto[]; extra: Values;
}

const blank = (): Draft => ({
  locationId: '', level: '', zone: '', locationText: '', category: '', work: '', action: '', face: null, severity: null,
  agencyId: null, agencyName: '', assignee: null, issueDate: '', dueDate: '', issueText: '', photos: [], extra: {},
});

const fromCase = (c: QsCaseDetail): Draft => ({
  locationId: c.location.location_id || '', level: c.location.level || '', zone: c.location.zone || '', locationText: c.location.text || '',
  category: c.category || '', work: c.work || '', action: c.action_required || '', face: c.face, severity: c.severity,
  agencyId: c.agency?.contractor_id ?? (c.agency?.name ? OTHER : null), agencyName: c.agency?.contractor_id ? '' : c.agency?.name || '',
  assignee: c.assigned_to, issueDate: c.issue_date, dueDate: c.due_date || '', issueText: c.issue_text || '',
  photos: c.issue_photos || [], extra: c.extra?.values || {},
});

/** Choices of a pick-from-list field: the list, plus the value the record has when it is no longer in the list. */
const withCurrent = (list: string[], current: string | null | undefined) => (current && !list.includes(current) ? [...list, current] : list);

/** Clears what the new kind's form does not show, and picks that are not in its lists. Site, location, issue and photos stay. */
function keepFor(cur: Draft, k: QsKindMeta): Draft {
  const F = k.form.fields;
  return {
    ...cur,
    category: F.category.on && k.lists.category.includes(cur.category) ? cur.category : '',
    work: F.work.on ? cur.work : '',
    action: F.action.on ? cur.action : '',
    face: F.face.on && cur.face && k.lists.face.includes(cur.face) ? cur.face : null,
    severity: F.severity.on && cur.severity && k.lists.severity.includes(cur.severity) ? cur.severity : null,
    agencyId: F.agency.on ? cur.agencyId : null,
    agencyName: F.agency.on ? cur.agencyName : '',
    extra: {},
  };
}

/**
 * One raise form for NCR, snag and safety observation (or an edit of a record's issue fields): pick the kind, and every
 * field follows that kind's form settings (shown, required, named; photo and video rules; default due days). Defaults
 * come from the site's settings, so on site it is: photo, a line of text, raise.
 */
export function RaiseDrawer({ kind: startKind, open, onClose, onDone, sites, existing, defaultSiteId }: {
  /** The kind picked first (the register it was opened from). Editing: the record's kind, locked. */
  kind: QsKind; open: boolean; onClose: () => void; onDone: (c: QsCaseDetail) => void; sites: QsSites | null; existing?: QsCaseDetail | null;
  /** The site the register is filtered to, when it is. */
  defaultSiteId?: number | null;
}) {
  const editing = Boolean(existing);
  // The record's site; else the register's site filter; else the person's own site (primary, or their only one).
  const firstSite = existing?.site.id ?? defaultSiteId ?? firstSiteOf(sites);
  const [kind, setKind] = React.useState<QsKind>(existing?.kind ?? startKind);
  const [siteId, setSiteId] = React.useState<number | null>(firstSite);
  const [d, setD] = React.useState<Draft>(blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const uuid = React.useRef(newUuid());
  const touchedAssignee = React.useRef(false);
  const touchedDue = React.useRef(false);

  // A fresh form each time the drawer opens.
  React.useEffect(() => {
    if (!open) return;
    setKind(existing?.kind ?? startKind);
    setSiteId(firstSite);
    setD(existing ? fromCase(existing) : blank());
    setErrors({});
    setGeneral('');
    uuid.current = newUuid();
    touchedAssignee.current = editing;
    touchedDue.current = editing;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Every kind at once, so switching the kind needs no new request.
  const meta = useAsync(() => api.meta(siteId), [siteId], open && Boolean(siteId));
  const m = meta.data;
  const km = m?.kinds[kind] ?? null;
  const form = km?.form ?? null;
  const F = form?.fields;
  // Where and when it is raised. The kind's form may need location on (raise only; an edit just records it).
  const place = useStepPlace({ active: open, required: !editing && form?.gps === 'required' });
  const needPlace = place.required && place.state !== 'ready';
  // A location error clears once the device gives a place.
  React.useEffect(() => { if (place.state === 'ready') setErrors((e) => (e.geo ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'geo')) : e)); }, [place.state]);

  // Defaults of the site and kind: who fixes it, today, and the kind's default due date. What the person set stays.
  React.useEffect(() => {
    if (!m || !km || editing || !open) return;
    setD((cur) => {
      const issueDate = cur.issueDate || m.today;
      const due = km.form.due_days === null ? '' : addDaysIso(issueDate, km.form.due_days);
      return {
        ...cur,
        assignee: touchedAssignee.current ? cur.assignee : km.defaults.assignee,
        issueDate,
        dueDate: touchedDue.current ? cur.dueDate : due,
      };
    });
  }, [m, km, editing, open]);

  const set = (patch: Partial<Draft>) => {
    setD((cur) => ({ ...cur, ...patch }));
    const keys: Record<string, string[]> = {
      locationId: ['location_id', 'location_text'], level: ['level'], zone: ['zone'], locationText: ['location_text', 'location_id'], category: ['category'],
      work: ['work'], action: ['action_required'], face: ['face'], severity: ['severity'], agencyId: ['contractor_id', 'agency_name'], agencyName: ['agency_name', 'contractor_id'],
      assignee: ['assigned_to'], issueDate: ['issue_date'], dueDate: ['due_date'], issueText: ['issue_text'], photos: ['issue_photos'],
    };
    const drop = Object.keys(patch).flatMap((k) => keys[k] || []);
    if (drop.length) setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !drop.includes(k))));
  };

  const changeSite = (id: number) => {
    setSiteId(id);
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'site_id' && k !== 'geo')));
    setD((cur) => ({ ...cur, locationId: '', level: '', zone: '', agencyId: null, agencyName: '' }));
  };

  const changeKind = (k: QsKind) => {
    if (editing || k === kind) return;
    setKind(k);
    const next = m?.kinds[k];
    if (next) setD((cur) => keepFor(cur, next));
    setErrors({});
    setGeneral('');
  };

  const changeIssueDate = (v: string) => {
    // The default due date follows the issue date until the person picks one.
    if (!touchedDue.current && form && form.due_days !== null && v) set({ issueDate: v, dueDate: addDaysIso(v, form.due_days) });
    else set({ issueDate: v });
  };

  const locations = m?.layout.locations || [];
  const loc = locations.find((l) => l.id === d.locationId) || null;
  const agencies = m?.agencies || [];
  const extraFields = (existing ? existing.extra?.fields : km?.extra?.fields) || [];
  const extraErrors: Errors = Object.fromEntries(Object.entries(errors).filter(([k]) => k.startsWith('extra_values.')).map(([k, v]) => [k.slice(13), v]));
  const label = KIND[kind];
  const L = (k: Parameters<typeof fieldLabel>[1]) => fieldLabel(form, k);
  const media = form?.media ?? null;
  // An edit checks only the files added now against "videos allowed"; files the record has stay.
  const fresh = existing ? d.photos.filter((p) => !existing.issue_photos.some((x) => x.key === p.key)) : d.photos;

  const check = (): Record<string, string> => {
    const e: Record<string, string> = {};
    if (!siteId) e.site_id = 'Pick the site';
    if (!F) return e;
    if (place.required && place.state === 'failed') e.geo = place.error || 'Turn on location and try again';
    if (F.location.required && !d.locationId && !d.locationText.trim()) e[locations.length ? 'location_id' : 'location_text'] = 'Say where it is';
    const need = (k: 'category' | 'work' | 'action' | 'face' | 'severity', field: string, v: string | null) => {
      if (F[k].on && F[k].required && !(v || '').trim()) e[field] = `Pick the ${L(k).toLowerCase()}`;
    };
    need('category', 'category', d.category);
    need('work', 'work', d.work);
    need('action', 'action_required', d.action);
    need('face', 'face', d.face);
    need('severity', 'severity', d.severity);
    if (F.agency.on) {
      if (d.agencyId === OTHER && !d.agencyName.trim()) e.agency_name = `Type the ${L('agency').toLowerCase()} name`;
      else if (F.agency.required && !(d.agencyId && d.agencyId > 0) && !d.agencyName.trim()) e.contractor_id = `Pick the ${L('agency').toLowerCase()}`;
    }
    if (!d.issueText.trim()) e.issue_text = 'Describe the issue';
    const photoErr = mediaError(d.photos, media, Boolean(media?.issue_required), 'of the issue', fresh);
    if (photoErr) e.issue_photos = photoErr;
    if (!d.dueDate) e.due_date = 'Pick the due date';
    else if (d.issueDate && d.dueDate < d.issueDate) e.due_date = 'Cannot be before the issue date';
    for (const [k, v] of Object.entries(validate(extraFields, d.extra))) e[`extra_values.${k}`] = v;
    return e;
  };

  const submit = async () => {
    if (!F) return;
    setGeneral('');
    const local = check();
    setErrors(local);
    if (Object.keys(local).length) return;
    // Only the fields this kind shows; the server keeps the rest as they are (an edit) or empty (a raise).
    const body: QsIssueInput = {
      location_id: locations.length ? d.locationId || null : null,
      level: loc?.levels.length ? d.level || null : null,
      zone: loc?.zones?.length ? d.zone || null : null,
      location_text: d.locationText.trim() || null,
      ...(F.category.on ? { category: d.category || null } : {}),
      ...(F.work.on ? { work: d.work.trim() || null } : {}),
      ...(F.action.on ? { action_required: d.action.trim() || null } : {}),
      ...(F.face.on ? { face: d.face } : {}),
      ...(F.severity.on ? { severity: d.severity } : {}),
      ...(F.agency.on ? {
        contractor_id: d.agencyId && d.agencyId > 0 ? d.agencyId : null,
        agency_name: d.agencyId && d.agencyId > 0 ? agencies.find((a) => a.id === d.agencyId)?.name || null : d.agencyName.trim() || null,
      } : {}),
      assigned_to: d.assignee?.id ?? null,
      issue_date: d.issueDate || null,
      due_date: d.dueDate,
      issue_text: d.issueText.trim(),
      issue_photos: toPhotos(d.photos),
      ...(extraFields.length ? { extra_values: d.extra } : {}),
    };
    setBusy(true);
    try {
      const { place: at, missing } = await place.take();
      if (missing) { setErrors({ geo: place.error || 'Turn on location and try again' }); return; }
      const out = existing
        ? await api.update(existing.id, { ...body, ...at })
        : await api.raise({ ...body, kind, site_id: siteId as number, client_uuid: uuid.current, ...at });
      showSuccess(existing ? 'Saved' : `${out.number} raised`);
      onDone(out);
    } catch (e) {
      const f = formErrors(e);
      setErrors(f.fields);
      setGeneral(f.general);
    } finally { setBusy(false); }
  };

  const siteList = sites?.sites || [];
  const groups = siteGroups(sites);
  const fixedSite = editing ? existing?.site ?? null : siteList.length === 1 ? siteList[0] : null;
  return (
    <Drawer open={open} onClose={onClose} title={editing ? `Edit ${existing?.number}` : label.raise} maxWidthClassName="sm:max-w-xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          {!general && Object.keys(errors).length > 0 && <p className="mr-auto text-xs font-medium text-[var(--tt-danger)]">Fix the fields marked in red.</p>}
          {!general && !Object.keys(errors).length && km && needPlace && <p className="mr-auto text-xs text-fg-muted">{place.state === 'locating' ? 'Waiting for your location…' : 'Turn on location to raise it.'}</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn loading={busy} disabled={!km || needPlace} onClick={submit}>{editing ? 'Save' : label.raise}</Btn>
        </div>
      )}>
      <div className="space-y-4">
        <div>
          <span className="mb-1.5 block text-xs font-semibold text-fg sm:text-[13px]">Record</span>
          <SegmentedControl<QsKind> fitText value={kind} onChange={changeKind} disabled={editing}
            options={KINDS.map((k) => ({ value: k, label: m?.kinds[k]?.label || KIND[k].one }))} />
          {editing && <p className="mt-1 text-[11px] text-fg-muted">A saved record keeps its kind.</p>}
        </div>

        {fixedSite ? (
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-fg sm:text-[13px]">Site</span>
            <p className="flex h-10 items-center gap-2 rounded-lg border border-line bg-bg-subtle px-3 text-sm font-medium text-fg"><MapPin className="h-3.5 w-3.5 shrink-0 text-fg-muted" /><span className="truncate">{siteName(fixedSite)}</span></p>
          </div>
        ) : !editing && siteList.length > 1 && (
          <Field label="Site" required error={errors.site_id} hint={!siteId ? 'Pick the site first: the form follows its towers and defaults.' : undefined}>
            <select value={siteId ?? ''} onChange={(e) => { if (e.target.value) changeSite(Number(e.target.value)); }} aria-label="Site" aria-invalid={Boolean(errors.site_id)} className={inputCls(errors.site_id)}>
              {!siteId && <option value="">Pick the site</option>}
              {groups.grouped ? (
                <>
                  <optgroup label="My sites">{groups.mine.map((x) => <option key={x.id} value={x.id}>{siteName(x)}</option>)}</optgroup>
                  <optgroup label="Other sites">{groups.other.map((x) => <option key={x.id} value={x.id}>{siteName(x)}</option>)}</optgroup>
                </>
              ) : siteList.map((x) => <option key={x.id} value={x.id}>{siteName(x)}</option>)}
            </select>
          </Field>
        )}
        {!siteList.length && !editing && <p className="text-sm text-[var(--tt-danger)]">You are not assigned to any site. Ask your admin to add you to a site.</p>}
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        {meta.loading && !m && siteId && <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <div key={i} className="h-10 animate-pulse rounded-lg bg-bg-subtle" />)}</div>}

        {m && km && F && (
          <>
            <Field label={media?.video ? 'Photos or videos of the issue' : 'Photos of the issue'} required={media?.issue_required} error={errors.issue_photos} hint={mediaHint(media)}>
              <PhotoPicker value={d.photos} onChange={(v) => set({ photos: v })} error={errors.issue_photos} media={media} ariaLabel="Add issue photo" />
            </Field>

            <Field label="Issue" required error={errors.issue_text}>
              <textarea value={d.issueText} onChange={(e) => set({ issueText: e.target.value })} maxLength={2000} rows={3} aria-label="Issue" aria-invalid={Boolean(errors.issue_text)}
                placeholder={kind === 'safety' ? 'What was seen, e.g. worker at height without harness' : 'What is wrong'} className={areaCls(errors.issue_text)} />
            </Field>

            {locations.length ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label={L('location')} required={F.location.required} error={errors.location_id}>
                  <select value={d.locationId} onChange={(e) => set({ locationId: e.target.value, level: '', zone: '' })} aria-label="Tower or area" className={inputCls(errors.location_id)}>
                    <option value="">Pick tower or area</option>
                    {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </Field>
                {loc && loc.levels.length > 0 && (
                  <Field label="Level" error={errors.level}>
                    <select value={d.level} onChange={(e) => set({ level: e.target.value })} aria-label="Level" className={inputCls(errors.level)}>
                      <option value="">Any</option>
                      {loc.levels.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                  </Field>
                )}
                {loc && (loc.zones?.length ?? 0) > 0 && (
                  <Field label="Pour / zone" error={errors.zone}>
                    <select value={d.zone} onChange={(e) => set({ zone: e.target.value })} aria-label="Pour or zone" className={inputCls(errors.zone)}>
                      <option value="">Any</option>
                      {loc.zones!.map((z) => <option key={z} value={z}>{z}</option>)}
                    </select>
                  </Field>
                )}
                <Field label="Exact spot" error={errors.location_text} className="sm:col-span-3">
                  <input value={d.locationText} onChange={(e) => set({ locationText: e.target.value })} maxLength={200} aria-label="Exact spot" placeholder="Optional, e.g. Flat 1203, kitchen" className={inputCls(errors.location_text)} />
                </Field>
              </div>
            ) : (
              <Field label={L('location')} required={F.location.required} error={errors.location_text} hint="This site has no towers set up yet: type where it is.">
                <input value={d.locationText} onChange={(e) => set({ locationText: e.target.value })} maxLength={200} aria-label={L('location')} placeholder="e.g. Tower B, 4th slab, grid C-4" className={inputCls(errors.location_text)} />
              </Field>
            )}

            {(F.category.on || F.work.on || F.action.on) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {F.category.on && (
                  <Field label={L('category')} required={F.category.required} error={errors.category}>
                    <select value={d.category} onChange={(e) => set({ category: e.target.value })} aria-label={L('category')} className={inputCls(errors.category)}>
                      <option value="">{F.category.required ? 'Pick' : 'None'}</option>
                      {withCurrent(km.lists.category, d.category).map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </Field>
                )}
                {F.work.on && (
                  <Field label={L('work')} required={F.work.required} error={errors.work}>
                    <ListText value={d.work} onChange={(v) => set({ work: v })} options={km.lists.work} error={errors.work} placeholder="Pick or type" ariaLabel={L('work')} />
                  </Field>
                )}
                {F.action.on && (
                  <Field label={L('action')} required={F.action.required} error={errors.action_required} className={[F.category.on, F.work.on, F.action.on].filter(Boolean).length % 2 ? 'sm:col-span-2' : undefined}>
                    <ListText value={d.action} onChange={(v) => set({ action: v })} options={km.lists.action} error={errors.action_required} placeholder="Pick or type" ariaLabel={L('action')} />
                  </Field>
                )}
              </div>
            )}

            {(F.face.on || F.severity.on) && (
              <div className="grid gap-3 sm:grid-cols-2">
                {F.face.on && (
                  <Field label={L('face')} required={F.face.required} error={errors.face}>
                    <Choice ariaLabel={L('face')} value={d.face} onChange={(v) => set({ face: v })} error={errors.face}
                      options={withCurrent(km.lists.face, editing ? existing?.face : null).map((f) => ({ value: f, label: f }))} />
                  </Field>
                )}
                {F.severity.on && (
                  <Field label={L('severity')} required={F.severity.required} error={errors.severity}>
                    <Choice ariaLabel={L('severity')} value={d.severity} onChange={(v) => set({ severity: v })} error={errors.severity}
                      options={withCurrent(km.lists.severity, editing ? existing?.severity : null).map((s) => ({ value: s, label: s }))} />
                  </Field>
                )}
              </div>
            )}

            <Field label="Assigned to" error={errors.assigned_to} hint={d.assignee ? 'The staff member who gets it fixed' : 'Empty: anyone at the site can pick it up'}>
              <PersonPicker ariaLabel="Assigned to" placeholder={OPEN_PICK} value={d.assignee} siteId={siteId} error={errors.assigned_to}
                onChange={(v) => { touchedAssignee.current = true; set({ assignee: v }); }} />
            </Field>
            {km.approval && (
              <p className="-mt-2 text-[11px] text-fg-muted">
                {km.approval.default || !km.approval.steps.length ? (
                  <><span className="font-semibold text-fg">Checked by:</span> Raised by</>
                ) : (
                  <><span className="font-semibold text-fg">Approval levels:</span> {km.approval.steps.map((st) => `${st.name}${st.conditional ? ' (if conditions)' : ''}`).join(' → ')}</>
                )}
              </p>
            )}

            {F.agency.on && (
              <Field label={L('agency')} required={F.agency.required} error={errors.contractor_id || errors.agency_name} hint="The contractor doing the work">
                {agencies.length ? (
                  <div className="space-y-2">
                    <select value={d.agencyId ?? ''} aria-label={L('agency')} className={inputCls(errors.contractor_id || (d.agencyId !== OTHER ? errors.agency_name : undefined))}
                      onChange={(e) => set({ agencyId: e.target.value === '' ? null : Number(e.target.value), agencyName: '' })}>
                      <option value="">None</option>
                      {agencies.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      <option value={OTHER}>Other (type the name)</option>
                    </select>
                    {d.agencyId === OTHER && <input autoFocus value={d.agencyName} onChange={(e) => set({ agencyName: e.target.value })} maxLength={150} aria-label={`${L('agency')} name`} placeholder="Name" className={inputCls(errors.agency_name)} />}
                  </div>
                ) : (
                  <input value={d.agencyName} onChange={(e) => set({ agencyName: e.target.value, agencyId: null })} maxLength={150} aria-label={L('agency')} placeholder={F.agency.required ? 'Name' : 'Optional'} className={inputCls(errors.contractor_id || errors.agency_name)} />
                )}
              </Field>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Issue date" error={errors.issue_date}>
                <input type="date" value={d.issueDate} max={m.today} onChange={(e) => changeIssueDate(e.target.value)} aria-label="Issue date" className={inputCls(errors.issue_date)} />
              </Field>
              <Field label="Due date" required error={errors.due_date}
                hint={!editing && form && form.due_days !== null ? `Default: ${form.due_days === 0 ? 'the issue date' : `${form.due_days} day${form.due_days === 1 ? '' : 's'} after the issue date`}` : undefined}>
                <input type="date" value={d.dueDate} min={d.issueDate || undefined} onChange={(e) => { touchedDue.current = true; set({ dueDate: e.target.value }); }} aria-label="Due date" className={inputCls(errors.due_date)} />
                {!editing && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {DUE_PRESETS.map((p) => {
                      const v = addDaysIso(d.issueDate || m.today, p.days);
                      return <button key={p.days} type="button" onClick={() => { touchedDue.current = true; set({ dueDate: v }); }} className={`h-7 rounded-md border px-2 text-[11px] font-semibold ${d.dueDate === v ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line text-fg-muted hover:bg-bg-subtle hover:text-fg'}`}>{p.label}</button>;
                    })}
                  </div>
                )}
              </Field>
            </div>

            <PlaceRow place={place} error={errors.geo} />

            {extraFields.length > 0 && (
              <div className="space-y-3 border-t border-line pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">More details</p>
                <FormRenderer schema={{ version: 1, fields: extraFields }} values={d.extra} onChange={(v) => setD((cur) => ({ ...cur, extra: v }))} errors={extraErrors} env={{ upload: async (f) => { const a = await api.upload(f); return { ...a, url: a.url ?? undefined }; } }} />
              </div>
            )}
          </>
        )}
      </div>
    </Drawer>
  );
}
