'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { MAX_ASSIGNEES } from '../constants/qs.constants';
import { useStepPlace, type StepPlace } from '../hooks/useStepPlace';
import type { QsCaseDetail, QsForm, QsPhoto, QsStepPlace, Ref } from '../types/qs.types';
import { formErrors, mediaError, mediaHint, toPhotos } from '../utils/qs.utils';
import { areaCls, Field, inputCls, PeoplePicker, PhotoPicker, PlaceRow } from './parts';

/** Steps done in a dialog. Submitting work, approving and sending back sit on the record page itself (CaseSteps). */
export type CaseAction = 'reassign' | 'due' | 'cancel' | 'comment' | 'ncr';

export type Errs = Record<string, string>;

/**
 * Runs a step with the phone's place and time (`geo`, `captured_at`). A refused field shows under that field (`geo` on the
 * location row), anything else as plain red text by the buttons. When the kind needs location and there is none, the step
 * is not sent.
 */
export function useStep(onDone: (c: QsCaseDetail) => void, ok: string, place: StepPlace) {
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Errs>({});
  const [general, setGeneral] = React.useState('');
  const run = async (local: Errs, call: (at: QsStepPlace) => Promise<QsCaseDetail>) => {
    setGeneral('');
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const { place: at, missing } = await place.take();
      if (missing) { setErrors({ geo: place.error || 'Turn on location and try again' }); return; }
      const out = await call(at);
      showSuccess(ok);
      onDone(out);
    } catch (e) { const f = formErrors(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };
  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));
  // A location error clears once the device gives a place.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (place.state === 'ready') clear('geo'); }, [place.state]);
  return { busy, errors, general, run, clear };
}

function Shell({ title, onClose, busy, cta, onSubmit, general, danger, place, geoError, children }: {
  title: string; onClose: () => void; busy: boolean; cta: string; onSubmit: () => void; general: string; danger?: boolean; place: StepPlace; geoError?: string; children: React.ReactNode;
}) {
  return (
    <Dialog open onClose={onClose} title={title} maxWidthClassName="max-w-lg"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onSubmit}>{cta}</Btn>
        </div>
      )}>
      <div className="space-y-4">
        {children}
        <PlaceRow place={place} error={geoError} />
      </div>
    </Dialog>
  );
}

type StepProps = { c: QsCaseDetail; onClose: () => void; onDone: (c: QsCaseDetail) => void };

function ReassignDialog({ c, onClose, onDone }: StepProps) {
  const place = useStepPlace();
  const s = useStep(onDone, 'Reassigned', place);
  const now = c.assignees?.length ? c.assignees : c.assigned_to ? [c.assigned_to] : [];
  const [people, setPeople] = React.useState<Ref[]>(now);
  const [note, setNote] = React.useState('');
  const submit = () => {
    const e: Errs = {};
    const ids = people.map((p) => p.id);
    if (!ids.length) e.assignees = 'Pick who will fix it';
    else if (ids.length > MAX_ASSIGNEES) e.assignees = `Assign at most ${MAX_ASSIGNEES} people`;
    else if (JSON.stringify(ids) === JSON.stringify(now.map((p) => p.id))) e.assignees = 'Pick someone new, or cancel';
    void s.run(e, (at) => api.reassign(c.id, { assignees: ids, ...(note.trim() ? { note: note.trim() } : {}), ...at }));
  };
  const err = s.errors.assignees || s.errors.assigned_to;
  return (
    <Shell title={`Reassign ${c.number}`} onClose={onClose} busy={s.busy} cta="Reassign" onSubmit={submit} general={s.general} place={place} geoError={s.errors.geo}>
      <Field label="Assigned to" required error={err}
        hint={people.length > 1 ? 'Any one of them can fix it. The first is the lead.' : undefined}>
        <PeoplePicker ariaLabel="Assigned to" placeholder="Pick who fixes it" value={people} siteId={c.site.id} error={err} onChange={(v) => { setPeople(v); s.clear('assignees', 'assigned_to'); }} />
      </Field>
      <Field label="Note" error={s.errors.note}>
        <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} aria-label="Note" placeholder="Optional" className={inputCls(s.errors.note)} />
      </Field>
    </Shell>
  );
}

function DueDialog({ c, onClose, onDone }: StepProps) {
  const place = useStepPlace();
  const s = useStep(onDone, 'Due date changed', place);
  const [due, setDue] = React.useState(c.due_date || '');
  const [reason, setReason] = React.useState('');
  const submit = () => {
    const e: Errs = {};
    if (!due) e.due_date = 'Pick the new due date';
    else if (due === c.due_date) e.due_date = 'Pick a different date';
    if (!reason.trim()) e.reason = 'Say why it changes';
    void s.run(e, (at) => api.changeDue(c.id, { due_date: due, reason: reason.trim(), ...at }));
  };
  return (
    <Shell title={`Change due date of ${c.number}`} onClose={onClose} busy={s.busy} cta="Change due date" onSubmit={submit} general={s.general} place={place} geoError={s.errors.geo}>
      <Field label="New due date" required error={s.errors.due_date} hint={c.original_due_date && c.original_due_date !== c.due_date ? `First due date: ${c.original_due_date}` : undefined}>
        <input type="date" value={due} min={c.issue_date} onChange={(e) => { setDue(e.target.value); s.clear('due_date'); }} aria-label="New due date" className={inputCls(s.errors.due_date)} />
      </Field>
      <Field label="Reason" required error={s.errors.reason}>
        <input value={reason} maxLength={500} onChange={(e) => { setReason(e.target.value); s.clear('reason'); }} aria-label="Reason" className={inputCls(s.errors.reason)} />
      </Field>
    </Shell>
  );
}

function CancelDialog({ c, onClose, onDone }: StepProps) {
  const place = useStepPlace();
  const s = useStep(onDone, `${c.number} cancelled`, place);
  const [reason, setReason] = React.useState('');
  const submit = () => void s.run(reason.trim() ? {} : { reason: 'Say why it is cancelled' }, (at) => api.cancel(c.id, { reason: reason.trim(), ...at }));
  return (
    <Shell title={`Cancel ${c.number}?`} onClose={onClose} busy={s.busy} cta="Cancel record" danger onSubmit={submit} general={s.general} place={place} geoError={s.errors.geo}>
      <p className="text-sm text-fg-muted">It stays in the register as cancelled and is never counted as late.</p>
      <Field label="Reason" required error={s.errors.reason}>
        <input autoFocus value={reason} maxLength={500} onChange={(e) => { setReason(e.target.value); s.clear('reason'); }} aria-label="Reason" placeholder="e.g. Raised twice" className={inputCls(s.errors.reason)} />
      </Field>
    </Shell>
  );
}

/** Only why it needs an NCR: everything else is copied from the observation. `onDone` gets the new NCR. */
function RaiseNcrDialog({ c, onClose, onDone }: StepProps) {
  const place = useStepPlace();
  const s = useStep(onDone, 'Safety NCR raised', place);
  const [reason, setReason] = React.useState('');
  const submit = () => void s.run(reason.trim() ? {} : { reason: 'Say why this needs an NCR' }, (at) => api.raiseNcr(c.id, { reason: reason.trim(), ...at }));
  return (
    <Shell title={`Raise NCR from ${c.number}`} onClose={onClose} busy={s.busy} cta="Raise NCR" onSubmit={submit} general={s.general} place={place} geoError={s.errors.geo}>
      <p className="text-sm text-fg-muted">Use this when it is serious or happens again. The place, photos and people are copied from this observation.</p>
      <Field label="Why it needs an NCR" required error={s.errors.reason}>
        <textarea autoFocus rows={3} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); s.clear('reason'); }} aria-label="Why it needs an NCR" placeholder="e.g. Same worker without harness, third time" className={areaCls(s.errors.reason)} />
      </Field>
    </Shell>
  );
}

function CommentDialog({ c, form, onClose, onDone }: StepProps & { form: QsForm }) {
  const place = useStepPlace();
  const s = useStep(onDone, 'Comment added', place);
  const [note, setNote] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const submit = () => {
    const e: Errs = {};
    if (!note.trim() && !photos.length) e.note = 'Write the comment';
    const photoErr = mediaError(photos, form.media, false, '');
    if (photoErr) e.photos = photoErr;
    void s.run(e, (at) => api.comment(c.id, { note: note.trim(), photos: toPhotos(photos), ...at }));
  };
  return (
    <Shell title={`Comment on ${c.number}`} onClose={onClose} busy={s.busy} cta="Add comment" onSubmit={submit} general={s.general} place={place} geoError={s.errors.geo}>
      <Field label="Comment" required error={s.errors.note}>
        <textarea autoFocus rows={3} maxLength={2000} value={note} onChange={(e) => { setNote(e.target.value); s.clear('note'); }} aria-label="Comment" className={areaCls(s.errors.note)} />
      </Field>
      <Field label={form.media.video ? 'Photos or videos' : 'Photos'} error={s.errors.photos} hint={mediaHint(form.media)}>
        <PhotoPicker value={photos} onChange={(v) => { setPhotos(v); s.clear('photos'); }} error={s.errors.photos} media={form.media} ariaLabel="Add photo to comment" />
      </Field>
    </Shell>
  );
}

/** `form`: the record's kind form (photo and video rules for a comment). A comment waits for it. */
export function CaseActionDialog({ action, c, form, onClose, onDone, onNcr }: { action: CaseAction | null; c: QsCaseDetail; form: QsForm | null; onClose: () => void; onDone: (c: QsCaseDetail) => void; onNcr: (ncr: QsCaseDetail) => void }) {
  if (!action) return null;
  const props = { c, onClose, onDone };
  switch (action) {
    case 'reassign': return <ReassignDialog {...props} />;
    case 'due': return <DueDialog {...props} />;
    case 'cancel': return <CancelDialog {...props} />;
    case 'ncr': return <RaiseNcrDialog c={c} onClose={onClose} onDone={onNcr} />;
    case 'comment': return form ? <CommentDialog {...props} form={form} /> : null;
    default: return null;
  }
}
