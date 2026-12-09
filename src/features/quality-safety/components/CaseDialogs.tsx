'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { OPEN_ASSIGNEE, OPEN_PICK } from '../constants/qs.constants';
import { useStepPlace, type StepPlace } from '../hooks/useStepPlace';
import type { QsCaseDetail, QsForm, QsPhoto, QsStepPlace, Ref } from '../types/qs.types';
import { formErrors, mediaError, mediaHint, toPhotos } from '../utils/qs.utils';
import { areaCls, Field, inputCls, PersonPicker, PhotoPicker, PlaceRow } from './parts';

/** Steps done in a dialog. Submitting work, approving and sending back sit on the record page itself (CaseSteps). */
export type CaseAction = 'reassign' | 'due' | 'cancel' | 'comment';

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
  const [assignee, setAssignee] = React.useState<Ref | null>(c.assigned_to);
  const [note, setNote] = React.useState('');
  const submit = () => {
    const e: Errs = {};
    // Open again (no assignee) only while nobody has answered it yet.
    if (!assignee && c.status !== 'open') e.assigned_to = 'Pick who will fix it';
    const body: { assigned_to?: number | null; note?: string } = {};
    if (assignee?.id !== c.assigned_to?.id) body.assigned_to = assignee?.id ?? null;
    if (!e.assigned_to && body.assigned_to === undefined) e.assigned_to = 'Pick someone else, or cancel';
    if (note.trim()) body.note = note.trim();
    void s.run(e, (at) => api.reassign(c.id, { ...body, ...at }));
  };
  return (
    <Shell title={`Reassign ${c.number}`} onClose={onClose} busy={s.busy} cta="Reassign" onSubmit={submit} general={s.general} place={place} geoError={s.errors.geo}>
      <Field label="Assigned to" required={c.status !== 'open'} error={s.errors.assigned_to} hint={c.status === 'open' ? (assignee ? 'Clear it to make it open again' : OPEN_ASSIGNEE) : undefined}>
        <PersonPicker ariaLabel="Assigned to" placeholder={c.status === 'open' ? OPEN_PICK : undefined} value={assignee} siteId={c.site.id} error={s.errors.assigned_to} onChange={(v) => { setAssignee(v); s.clear('assigned_to'); }} />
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
export function CaseActionDialog({ action, c, form, onClose, onDone }: { action: CaseAction | null; c: QsCaseDetail; form: QsForm | null; onClose: () => void; onDone: (c: QsCaseDetail) => void }) {
  if (!action) return null;
  const props = { c, onClose, onDone };
  switch (action) {
    case 'reassign': return <ReassignDialog {...props} />;
    case 'due': return <DueDialog {...props} />;
    case 'cancel': return <CancelDialog {...props} />;
    case 'comment': return form ? <CommentDialog {...props} form={form} /> : null;
    default: return null;
  }
}
