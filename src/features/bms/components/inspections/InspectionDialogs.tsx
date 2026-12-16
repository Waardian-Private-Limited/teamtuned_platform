'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Dialog } from '@/components/ui/Dialog';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { StepPlace } from '@/features/quality-safety/hooks/useStepPlace';
import type { QsPhoto, QsStepPlace } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/inspections.api';
import type { InspectionDetail } from '../../api/inspections.api';
import { dropErrors, fromLocalInput, More, otherErrors } from '../ui';
import { type Inspector, InspectorField, inspectorId, startInspector, useMyEmployeeId } from './InspectorField';

/** Steps done in a dialog. Inspecting sits on the page; the sign-off has its own drawer. */
export type InspectionAction = 'approve' | 'send_back' | 'reject' | 'reassign' | 'cancel' | 'comment' | 'reinspect';

type Errs = Record<string, string>;

/** Runs one step: errors under their fields, anything else by the buttons. */
function useRun(onDone: (d: InspectionDetail) => void, ok: string, place?: StepPlace) {
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Errs>({});
  const [general, setGeneral] = React.useState('');
  const run = async (local: Errs, call: (at: QsStepPlace) => Promise<InspectionDetail>) => {
    setGeneral('');
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const at = place ? (await place.take()).place : {};
      const out = await call(at);
      showSuccess(ok);
      onDone(out);
    } catch (e) { const f = fieldErrorsOf(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };
  return { busy, errors, general, run, setErrors };
}

function Shell({ title, onClose, busy, cta, onSubmit, general, danger, children }: {
  title: string; onClose: () => void; busy: boolean; cta: string; onSubmit: () => void; general: string; danger?: boolean; children: React.ReactNode;
}) {
  return (
    <Dialog open onClose={onClose} title={title} maxWidthClassName="max-w-lg"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn variant={danger ? 'danger' : 'primary'} loading={busy} onClick={onSubmit} className="h-10 px-4">{cta}</Btn>
        </div>
      )}>
      <div className="space-y-4">{children}</div>
    </Dialog>
  );
}

type P = { ins: InspectionDetail; onClose: () => void; onDone: (d: InspectionDetail) => void; place: StepPlace };

function ApproveDialog({ ins, onClose, onDone, place }: P) {
  const s = useRun(onDone, 'Approved', place);
  const [note, setNote] = React.useState('');
  return (
    <Shell title={`Approve ${ins.number}?`} onClose={onClose} busy={s.busy} cta="Approve" general={s.general || otherErrors(s.errors, (k) => k === 'note')}
      onSubmit={() => void s.run({}, (at) => api.approve(ins.id, { note: note.trim() || null, ...at }))}>
      <p className="text-sm text-fg-muted">{ins.stage.name} at {ins.place.label || 'this place'}. The next level (or the client sign-off) is asked next, if any.</p>
      <Field label="Note" error={s.errors.note}>
        <input value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} aria-label="Note" placeholder="Optional" className={inputCls(s.errors.note)} />
      </Field>
    </Shell>
  );
}

function ReasonDialog({ ins, onClose, onDone, place, kind }: P & { kind: 'send_back' | 'reject' | 'cancel' }) {
  const words = {
    send_back: { title: `Send ${ins.number} back?`, cta: 'Send back', ok: 'Sent back', label: 'What is still wrong', body: 'It goes back to the inspector, who inspects it again (a new round).', need: 'Say what is still wrong' },
    reject: { title: `Reject ${ins.number}?`, cta: 'Reject', ok: 'Rejected', label: 'Why it is rejected', body: 'It stops here. Someone on it can raise it again after the work is redone.', need: 'Say why it is rejected' },
    cancel: { title: `Cancel ${ins.number}?`, cta: 'Cancel inspection', ok: 'Cancelled', label: 'Reason', body: 'It stays in the list as cancelled. A waiting approval is withdrawn.', need: 'Say why it is cancelled' },
  }[kind];
  const s = useRun(onDone, words.ok, kind === 'cancel' ? undefined : place);
  const [reason, setReason] = React.useState('');
  const call = (at: QsStepPlace) => (kind === 'send_back' ? api.sendBack(ins.id, { reason: reason.trim(), ...at })
    : kind === 'reject' ? api.reject(ins.id, { reason: reason.trim(), ...at }) : api.cancel(ins.id, reason.trim()));
  return (
    <Shell title={words.title} onClose={onClose} busy={s.busy} cta={words.cta} danger={kind !== 'send_back'} general={s.general || otherErrors(s.errors, (k) => k === 'reason')}
      onSubmit={() => void s.run(reason.trim() ? {} : { reason: words.need }, call)}>
      <p className="text-sm text-fg-muted">{words.body}</p>
      <Field label={words.label} required error={s.errors.reason}>
        <textarea autoFocus rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={words.label} className={areaCls(s.errors.reason)} />
      </Field>
    </Shell>
  );
}

function ReassignDialog({ ins, onClose, onDone }: P) {
  const s = useRun(onDone, 'Inspector changed');
  const meId = useMyEmployeeId();
  const [who, setWho] = React.useState<Inspector>(() => startInspector(meId, ins.assigned_to));
  const to = inspectorId(who, meId);
  return (
    <Shell title={`Who inspects ${ins.number}?`} onClose={onClose} busy={s.busy} cta="Save" general={s.general || otherErrors(s.errors, (k) => k === 'assigned_to')}
      onSubmit={() => void s.run(!to ? { assigned_to: 'Pick who inspects' } : to === ins.assigned_to?.id ? { assigned_to: 'Pick someone else, or go back' } : {}, () => api.reassign(ins.id, to!))}>
      <InspectorField siteId={ins.site.id} meId={meId} value={who} error={s.errors.assigned_to} onChange={(v) => { setWho(v); s.setErrors((e) => dropErrors(e, 'assigned_to')); }} />
    </Shell>
  );
}

const upload = (f: File) => api.upload(f);

function CommentDialog({ ins, onClose, onDone, place }: P) {
  const s = useRun(onDone, 'Comment added', place);
  const [note, setNote] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  return (
    <Shell title={`Comment on ${ins.number}`} onClose={onClose} busy={s.busy} cta="Add comment" general={s.general || otherErrors(s.errors, (k) => k === 'note' || k === 'photos')}
      onSubmit={() => void s.run(note.trim() || photos.length ? {} : { note: 'Write a comment' }, (at) => api.comment(ins.id, { note: note.trim(), photos: toPhotos(photos), ...at }))}>
      <Field label="Comment" error={s.errors.note}>
        <textarea autoFocus rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Comment" className={areaCls(s.errors.note)} />
      </Field>
      <Field label="Photos" error={s.errors.photos}>
        <PhotoPicker value={photos} max={6} upload={upload} error={s.errors.photos} ariaLabel="Add photo to comment" onChange={setPhotos} />
      </Field>
    </Shell>
  );
}

function ReinspectDialog({ ins, onClose, onDone }: P) {
  const s = useRun(onDone, 'Raised again');
  const meId = useMyEmployeeId();
  // The same inspector as before is ready picked; switch to Me or someone else.
  const [who, setWho] = React.useState<Inspector>(() => startInspector(meId, ins.assigned_to));
  const to = inspectorId(who, meId);
  const [readyAt, setReadyAt] = React.useState('');
  const [note, setNote] = React.useState('');
  return (
    <Shell title={`Raise ${ins.stage.name} again?`} onClose={onClose} busy={s.busy} cta="Raise again" general={s.general || otherErrors(s.errors, (k) => ['assigned_to', 'requested_for', 'note'].includes(k))}
      onSubmit={() => void s.run(to ? {} : { assigned_to: 'Pick who inspects' }, () => api.reinspect(ins.id, { assigned_to: to, note: note.trim() || null, requested_for: fromLocalInput(readyAt) }))}>
      <p className="text-sm text-fg-muted">A new inspection at {ins.place.label || 'the same place'}, for the same contractor, after the work is redone.</p>
      <InspectorField siteId={ins.site.id} meId={meId} value={who} error={s.errors.assigned_to} onChange={(v) => { setWho(v); s.setErrors((e) => dropErrors(e, 'assigned_to')); }} />
      <More open={Boolean(s.errors.requested_for || s.errors.note)}>
        <Field label="Ready for checking at" error={s.errors.requested_for}>
          <input type="datetime-local" value={readyAt} onChange={(e) => setReadyAt(e.target.value)} aria-label="Ready for checking at" className={`${inputCls(s.errors.requested_for)} sm:max-w-xs`} />
        </Field>
        <Field label="Note" error={s.errors.note}>
          <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" className={areaCls(s.errors.note)} />
        </Field>
      </More>
    </Shell>
  );
}

export function InspectionDialog({ action, ...p }: P & { action: InspectionAction | null }) {
  switch (action) {
    case 'approve': return <ApproveDialog {...p} />;
    case 'send_back': return <ReasonDialog {...p} kind="send_back" />;
    case 'reject': return <ReasonDialog {...p} kind="reject" />;
    case 'cancel': return <ReasonDialog {...p} kind="cancel" />;
    case 'reassign': return <ReassignDialog {...p} />;
    case 'comment': return <CommentDialog {...p} />;
    case 'reinspect': return <ReinspectDialog {...p} />;
    default: return null;
  }
}
