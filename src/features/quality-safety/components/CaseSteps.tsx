'use client';

import React from 'react';
import { CalendarClock, Check, CheckCheck, ChevronDown, Send, Undo2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Switch } from '@/components/ui/Switch';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import type { StepPlace } from '../hooks/useStepPlace';
import type { QsCaseDetail, QsDebitDecision, QsForm, QsPhoto } from '../types/qs.types';
import { date, fieldLabel, hasLaterLevel, mediaError, mediaHint, money, toPhotos } from '../utils/qs.utils';
import { areaCls, Field, inputCls, MoneyInput, PhotoPicker, PlaceRow } from './parts';
import { DebitChoice, linesTotal } from './DebitEditor';
import { useStep, type Errs } from './CaseDialogs';

// The steps that are the point of the record page, inline rather than in a dialog: the person fixing it submits the
// work; the approver approves or sends it back. One place hook for the page (asked once when the page opens).

type Props = { c: QsCaseDetail; form: QsForm; place: StepPlace; onDone: (c: QsCaseDetail) => void };

function Costs({ material, worker, onMaterial, onWorker, errors }: { material: number | null; worker: number | null; onMaterial: (v: number | null) => void; onWorker: (v: number | null) => void; errors: Errs }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <Field label="Material cost" error={errors.material_cost}><MoneyInput value={material} onChange={onMaterial} error={errors.material_cost} ariaLabel="Material cost" /></Field>
      <Field label="Labour cost" error={errors.worker_cost}><MoneyInput value={worker} onChange={onWorker} error={errors.worker_cost} ariaLabel="Labour cost" /></Field>
      <Field label="Total" className="col-span-2 sm:col-span-1"><div className="flex h-10 items-center rounded-lg border border-line bg-bg-subtle px-3 text-sm font-semibold tabular-nums text-fg">{money((material || 0) + (worker || 0))}</div></Field>
    </div>
  );
}

function Panel({ title, note, children, footer, id, className }: { title: string; note?: React.ReactNode; children: React.ReactNode; footer: React.ReactNode; id?: string; className?: string }) {
  return (
    <section id={id} className={cx('flex scroll-mt-4 flex-col rounded-xl border border-line bg-surface', className)}>
      <div className="border-b border-line px-3.5 py-3 sm:px-4">
        <h2 className="text-sm font-bold text-fg">{title}</h2>
        {note && <p className="mt-0.5 text-[11px] text-fg-muted">{note}</p>}
      </div>
      <div className="flex-1 space-y-4 p-3.5 sm:p-4">{children}</div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-3.5 py-3 sm:px-4">{footer}</div>
    </section>
  );
}

const General = ({ text }: { text: string }) => (text ? <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{text}</p> : null);

/** The work sent before it was taken back: the form opens filled with it (the same uploads can be sent again). */
export interface WorkPrefill { text: string; photos: QsPhoto[]; material: number | null; worker: number | null }

/**
 * The person fixing it: what was done, after photos (or videos), and the costs when the kind's form keeps them.
 * `prefill`: the work they just took back, to change and send again.
 */
export function SubmitWork({ c, form, place, onDone, prefill, editing, onCancel, onBlocked }: Props & { prefill?: WorkPrefill | null; editing?: boolean; onCancel?: () => void; /** Opens "Can't do it now". */ onBlocked?: () => void }) {
  const s = useStep(onDone, editing ? 'Your work is updated' : 'Work sent for approval', place);
  const [text, setText] = React.useState(prefill?.text ?? '');
  const [photos, setPhotos] = React.useState<QsPhoto[]>(prefill?.photos ?? []);
  const [material, setMaterial] = React.useState<number | null>(prefill ? prefill.material : c.material_cost);
  const [worker, setWorker] = React.useState<number | null>(prefill ? prefill.worker : c.worker_cost);
  const cost = form.fields.costs.on;
  const textField = form.fields.response_text;
  const textLabel = fieldLabel(form, 'response_text');
  // Correcting sent work does not ask for the place again: it was taken when the work was submitted.
  const blocked = !editing && place.required && place.state !== 'ready';
  const submit = () => {
    const e: Errs = {};
    const photoErr = mediaError(photos, form.media, form.media.response_required, 'of the work done');
    if (photoErr) e.response_photos = photoErr;
    if (textField.required && !text.trim()) e.response_text = `Say ${textLabel.toLowerCase()}`;
    const body = { response_text: text.trim() || undefined, response_photos: toPhotos(photos), ...(cost ? { material_cost: material, worker_cost: worker } : {}) };
    void s.run(e, (at) => (editing ? api.editResponse(c.id, { ...body, response_text: text.trim(), ...at }) : api.respond(c.id, { ...body, ...at })));
  };
  return (
    <Panel id="qs-step" title={editing ? 'Edit my work' : 'Submit work'}
      note={editing ? 'Change a wrong photo, the words or the costs. The approvers see the corrected work; the issue stays as it is.' : prefill ? 'Your work is back with you, filled in as you sent it. Change what was wrong (a photo, the words), then submit again.'
        : `Show the fix: it goes to ${c.approval?.steps.length ? 'the approvers' : 'the person who checks it'} next.${c.due_date ? ` Due ${date(c.due_date)}.` : ''}`}
      footer={(
        <>
          <General text={s.general} />
          {!s.general && blocked && <p className="mr-auto text-xs text-fg-muted">{place.state === 'locating' ? 'Waiting for your location…' : 'Turn on location to submit.'}</p>}
          {!editing && onBlocked && <Btn variant="secondary" icon={CalendarClock} disabled={s.busy} onClick={onBlocked} className="w-full sm:w-auto">Can&apos;t do it now</Btn>}
          {editing && onCancel && <Btn variant="secondary" disabled={s.busy} onClick={onCancel} className="w-full sm:w-auto">Cancel</Btn>}
          <Btn icon={Send} loading={s.busy} disabled={blocked} onClick={submit} className="w-full sm:w-auto">{editing ? 'Save changes' : 'Submit work'}</Btn>
        </>
      )}>
      <Field label={form.media.video ? 'Photos or videos after the fix' : 'Photos after the fix'} required={form.media.response_required} error={s.errors.response_photos} hint={mediaHint(form.media)}>
        <PhotoPicker value={photos} onChange={(v) => { setPhotos(v); s.clear('response_photos'); }} error={s.errors.response_photos} media={form.media} label="After photo" ariaLabel="Add after photo" />
      </Field>
      <Field label={textLabel} required={textField.required} error={s.errors.response_text} hint={textField.required ? undefined : 'Optional'}>
        <textarea rows={3} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); s.clear('response_text'); }} aria-label={textLabel} placeholder="What was done" className={areaCls(s.errors.response_text)} />
      </Field>
      {cost && <Costs material={material} worker={worker} onMaterial={(v) => { setMaterial(v); s.clear('material_cost'); }} onWorker={(v) => { setWorker(v); s.clear('worker_cost'); }} errors={s.errors} />}
      {!editing && <PlaceRow place={place} error={s.errors.geo} />}
    </Panel>
  );
}

/** Approve this level (a remark, the costs as checked, recover from the agency) and send back, side by side. */
export function Decide({ c, form, place, onDone }: Props) {
  const later = hasLaterLevel(c.approval);
  const a = useStep(onDone, later ? `${c.number} approved, sent to the next level` : `${c.number} approved and closed`, place);
  const b = useStep(onDone, 'Sent back', place);
  const [observation, setObservation] = React.useState('');
  const [material, setMaterial] = React.useState<number | null>(c.material_cost);
  const [worker, setWorker] = React.useState<number | null>(c.worker_cost);
  const [recover, setRecover] = React.useState(c.recover_from_agency);
  const [debit, setDebit] = React.useState<QsDebitDecision | null>(null);
  // The last level decides the debits; earlier levels are not asked.
  const askDebit = !later && Boolean(c.debits?.length);
  const [reason, setReason] = React.useState('');
  const [due, setDue] = React.useState('');
  const cost = form.fields.costs.on;
  const busy = a.busy || b.busy;
  const level = c.approval?.steps.find((st) => st.state === 'current')?.name;

  const approve = () => void a.run(askDebit && !debit ? { debit_decision: 'Pick Debit or Park' } : {}, (at) => api.close(c.id, {
    observation: observation.trim() || undefined, ...(cost ? { material_cost: material, worker_cost: worker, recover_from_agency: recover } : {}), ...(askDebit && debit ? { debit_decision: debit } : {}), ...at,
  }));
  const sendBack = () => {
    const e: Errs = {};
    if (!reason.trim()) e.reason = 'Say what is still wrong';
    if (due && due < c.issue_date) e.due_date = 'Cannot be before the issue date';
    void b.run(e, (at) => api.sendBack(c.id, { reason: reason.trim(), due_date: due || null, ...at }));
  };

  return (
    <div id="qs-step" className="scroll-mt-4 space-y-2">
      <div className={cx('grid gap-3', c.can.close && c.can.send_back && 'md:grid-cols-2')}>
        {c.can.close && (
          <Panel title={later ? 'Approve' : 'Approve and close'} note={[level ? `Your level: ${level}.` : '', later ? 'The next level checks it after you.' : 'The record closes when you approve.'].filter(Boolean).join(' ')}
            footer={<><General text={a.general} /><Btn icon={Check} loading={a.busy} disabled={busy} onClick={approve} className="w-full sm:w-auto">{later ? 'Approve' : 'Approve and close'}</Btn></>}>
            <Field label="Observation" error={a.errors.observation} hint="Optional remark on the fix">
              <textarea rows={3} maxLength={2000} value={observation} onChange={(e) => { setObservation(e.target.value); a.clear('observation'); }} aria-label="Observation" className={areaCls(a.errors.observation)} />
            </Field>
            {cost && (
              <>
                <Costs material={material} worker={worker} onMaterial={(v) => { setMaterial(v); a.clear('material_cost'); }} onWorker={(v) => { setWorker(v); a.clear('worker_cost'); }} errors={a.errors} />
                <div className="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
                  <div>
                    <p className="text-xs font-semibold text-fg sm:text-[13px]">Recover from agency</p>
                    <p className="text-[11px] text-fg-muted">{c.agency?.name ? `Deduct the cost from ${c.agency.name}'s bill.` : 'Deduct the cost from the agency’s bill.'}</p>
                  </div>
                  <Switch checked={recover} onChange={setRecover} label="Recover from agency" />
                </div>
              </>
            )}
            {askDebit && <DebitChoice total={linesTotal(c.debits || [])} value={debit} onChange={(v) => { setDebit(v); a.clear('debit_decision'); }} error={a.errors.debit_decision} />}
          </Panel>
        )}
        {c.can.send_back && (
          <Panel title="Send back" note="The work is not done right: it goes back to the person fixing it."
            footer={<><General text={b.general} /><Btn variant="secondary" icon={Undo2} loading={b.busy} disabled={busy} onClick={sendBack} className="w-full sm:w-auto">Send back</Btn></>}>
            <Field label="Reason" required error={b.errors.reason}>
              <textarea rows={3} maxLength={2000} value={reason} onChange={(e) => { setReason(e.target.value); b.clear('reason'); }} aria-label="Reason" placeholder="What is still wrong" className={areaCls(b.errors.reason)} />
            </Field>
            <Field label="New due date" error={b.errors.due_date} hint={`Optional. Now ${c.due_date ? date(c.due_date) : 'not set'}.`}>
              <input type="date" value={due} min={c.issue_date} onChange={(e) => { setDue(e.target.value); b.clear('due_date'); }} aria-label="New due date" className={inputCls(b.errors.due_date)} />
            </Field>
          </Panel>
        )}
      </div>
      <PlaceRow place={place} error={a.errors.geo || b.errors.geo} />
    </div>
  );
}

/**
 * Fix & close, for the site's approvers and Q&S managers (the kind's setting): an open record gets the work and closes at
 * once; one waiting for approval closes past its remaining levels. A reason is required: the timeline and the dashboard
 * show it as closed directly. `folded`: shown as a link under the approver's own step until opened.
 */
export function FixClose({ c, form, place, onDone, folded = false }: Props & { folded?: boolean }) {
  const open = c.status === 'open';
  const s = useStep(onDone, `${c.number} closed`, place);
  const [shown, setShown] = React.useState(!folded);
  const [reason, setReason] = React.useState('');
  const [text, setText] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [observation, setObservation] = React.useState('');
  const [material, setMaterial] = React.useState<number | null>(c.material_cost);
  const [worker, setWorker] = React.useState<number | null>(c.worker_cost);
  const [debit, setDebit] = React.useState<QsDebitDecision | null>(null);
  const askDebit = Boolean(c.debits?.length);
  const cost = form.fields.costs.on;
  const textField = form.fields.response_text;
  const textLabel = fieldLabel(form, 'response_text');
  const blocked = open && place.required && place.state !== 'ready';
  const title = open ? 'Fix & close' : 'Close now';

  if (!shown) {
    return (
      <button type="button" onClick={() => setShown(true)} className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-line px-3.5 py-2.5 text-left text-xs text-fg-muted hover:bg-bg-subtle sm:px-4">
        <span><span className="font-semibold text-fg">Close now</span> without the remaining levels</span>
        <ChevronDown className="h-4 w-4" />
      </button>
    );
  }
  const submit = () => {
    const e: Errs = {};
    if (reason.trim().length < 3) e.reason = 'Say why it is closed without a separate check';
    if (open) {
      const photoErr = mediaError(photos, form.media, form.media.response_required, 'of the work done');
      if (photoErr) e.response_photos = photoErr;
      if (textField.required && !text.trim()) e.response_text = `Say ${textLabel.toLowerCase()}`;
    }
    if (askDebit && !debit) e.debit_decision = 'Pick Debit or Park';
    void s.run(e, (at) => api.fixClose(c.id, {
      reason: reason.trim(), observation: observation.trim() || undefined,
      ...(open ? { response_text: text.trim() || undefined, response_photos: toPhotos(photos) } : {}),
      ...(cost ? { material_cost: material, worker_cost: worker } : {}), ...(askDebit && debit ? { debit_decision: debit } : {}), ...at,
    }));
  };
  return (
    <Panel id={folded ? undefined : 'qs-step'} title={title}
      note={open ? 'You add the work done and it closes at once, without a separate check.' : 'It closes now: the levels still waiting are skipped.'}
      footer={(
        <>
          <General text={s.general} />
          {!s.general && blocked && <p className="mr-auto text-xs text-fg-muted">{place.state === 'locating' ? 'Waiting for your location…' : 'Turn on location to close it.'}</p>}
          {folded && <Btn variant="ghost" disabled={s.busy} onClick={() => setShown(false)}>Not now</Btn>}
          <Btn variant="secondary" icon={CheckCheck} loading={s.busy} disabled={blocked} onClick={submit} className="w-full sm:w-auto">{title}</Btn>
        </>
      )}>
      <p className="rounded-lg border border-[var(--tt-danger)] px-3 py-2 text-[11px] text-fg">
        Shown on the timeline as <span className="font-semibold text-[var(--tt-danger)]">closed directly, no separate check</span>, with your reason. Everyone on the record is told.
      </p>
      {open && (
        <>
          <Field label={form.media.video ? 'Photos or videos after the fix' : 'Photos after the fix'} required={form.media.response_required} error={s.errors.response_photos} hint={mediaHint(form.media)}>
            <PhotoPicker value={photos} onChange={(v) => { setPhotos(v); s.clear('response_photos'); }} error={s.errors.response_photos} media={form.media} label="After photo" ariaLabel="Add after photo" />
          </Field>
          <Field label={textLabel} required={textField.required} error={s.errors.response_text} hint={textField.required ? undefined : 'Optional'}>
            <textarea rows={2} maxLength={2000} value={text} onChange={(e) => { setText(e.target.value); s.clear('response_text'); }} aria-label={textLabel} placeholder="What was done" className={areaCls(s.errors.response_text)} />
          </Field>
        </>
      )}
      <Field label="Why close it without a separate check" required error={s.errors.reason}>
        <textarea rows={2} maxLength={500} value={reason} onChange={(e) => { setReason(e.target.value); s.clear('reason'); }} aria-label="Reason" placeholder="For example: fixed it myself during the site round" className={areaCls(s.errors.reason)} />
      </Field>
      {!open && (
        <Field label="Observation" error={s.errors.observation} hint="Optional remark on the fix">
          <textarea rows={2} maxLength={2000} value={observation} onChange={(e) => { setObservation(e.target.value); s.clear('observation'); }} aria-label="Observation" className={areaCls(s.errors.observation)} />
        </Field>
      )}
      {cost && <Costs material={material} worker={worker} onMaterial={(v) => { setMaterial(v); s.clear('material_cost'); }} onWorker={(v) => { setWorker(v); s.clear('worker_cost'); }} errors={s.errors} />}
      {askDebit && <DebitChoice total={linesTotal(c.debits || [])} value={debit} onChange={(v) => { setDebit(v); s.clear('debit_decision'); }} error={s.errors.debit_decision} />}
      {open && <PlaceRow place={place} error={s.errors.geo} />}
    </Panel>
  );
}
