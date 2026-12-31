'use client';

import React from 'react';
import { CalendarClock, Check, CloudRain, CircleHelp, HardHat, Layers, Lock, Package, PencilRuler, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, formatDateTime, orgToday } from '@/lib/datetime';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { BLOCK_LABEL, BLOCK_REASONS } from '../constants/qs.constants';
import type { StepPlace } from '../hooks/useStepPlace';
import type { QsBlockReason, QsCaseDetail, QsForm, QsPhoto, QsTimeRequest } from '../types/qs.types';
import { date, mediaError, mediaHint, toPhotos } from '../utils/qs.utils';
import { areaCls, Field, inputCls, PhotoGrid, PhotoPicker, PlaceRow } from './parts';
import { useStep, type Errs } from './CaseDialogs';

// "Can't do it now": the person fixing it says what blocks the work, with photos and the date they suggest; whoever may
// move the due date sets the new one or says no.

const ICON: Record<QsBlockReason, React.ComponentType<{ className?: string }>> = {
  labour: HardHat, material: Package, drawing: PencilRuler, other_work: Layers, access: Lock, weather: CloudRain, other: CircleHelp,
};
export const BlockIcon = ({ reason, className }: { reason: QsBlockReason; className?: string }) => { const I = ICON[reason] || CircleHelp; return <I className={className} />; };

/** The first date that gives more time: today, or the day after the due date when that is later. */
const firstDay = (c: QsCaseDetail) => { const today = orgToday(); const next = c.due_date ? addDays(c.due_date, 1) : today; return next > today ? next : today; };

function dueProblem(d: string, c: QsCaseDetail): string | undefined {
  if (!d) return 'Pick a date';
  if (d < firstDay(c)) return c.due_date && d <= c.due_date ? 'Pick a date after the present due date' : 'Cannot be in the past';
  return undefined;
}

function DateField({ c, value, onChange, error, label }: { c: QsCaseDetail; value: string; onChange: (v: string) => void; error?: string; label: string }) {
  const today = orgToday();
  const base = c.due_date && c.due_date > today ? c.due_date : today;
  return (
    <Field label={label} required error={error} hint={c.due_date ? `Due now: ${date(c.due_date)}` : undefined}>
      <div className="flex flex-wrap items-center gap-1.5">
        <input type="date" value={value} min={firstDay(c)} onChange={(e) => onChange(e.target.value)} aria-label={label} className={cx(inputCls(error), 'w-auto flex-1')} />
        {[2, 5, 10].map((n) => {
          const d = addDays(base, n);
          return (
            <button key={n} type="button" aria-pressed={value === d} onClick={() => onChange(d)}
              className={cx('h-10 rounded-lg border px-3 text-xs font-semibold', value === d ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line text-fg hover:bg-bg-subtle')}>+{n} days</button>
          );
        })}
      </div>
    </Field>
  );
}

const box = 'rounded-xl border-2 border-fg bg-surface p-3.5 sm:p-4';

/** Asking for a new date, in place of Submit work until it is sent or closed. */
export function AskMoreTime({ c, form, place, onDone, onCancel }: { c: QsCaseDetail; form: QsForm; place: StepPlace; onDone: (c: QsCaseDetail) => void; onCancel: () => void }) {
  const s = useStep(onDone, 'Sent. You will hear the new due date', place);
  const [reason, setReason] = React.useState<QsBlockReason | null>(null);
  const [note, setNote] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [due, setDue] = React.useState('');
  const submit = () => {
    const e: Errs = {};
    if (!reason) e.reason_type = 'Pick what blocks the work';
    else if (reason === 'other' && !note.trim()) e.note = 'Say what blocks the work';
    const photoErr = photos.length ? mediaError(photos, form.media, false, '') : 'Add a photo that shows the problem';
    if (photoErr) e.photos = photoErr;
    const d = dueProblem(due, c);
    if (d) e.due_date = d;
    void s.run(e, (at) => api.askTime(c.id, { reason_type: reason!, note: note.trim() || undefined, photos: toPhotos(photos), due_date: due, ...at }));
  };
  return (
    <section id="qs-step" aria-label="Can't do it now" className={cx(box, 'scroll-mt-4 space-y-4')}>
      <div>
        <h2 className="text-base font-bold text-fg">What is stopping the work?</h2>
        <p className="mt-0.5 text-xs text-fg-muted">The person who checks it sees this and sets a new due date.</p>
      </div>
      <Field label="Reason" required error={s.errors.reason_type}>
        <div role="radiogroup" aria-label="Reason" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {BLOCK_REASONS.map((r) => (
            <button key={r} type="button" role="radio" aria-checked={reason === r} onClick={() => { setReason(r); s.clear('reason_type', 'note'); }}
              className={cx('flex min-h-[4.5rem] flex-col items-start justify-between gap-1.5 rounded-lg border p-2.5 text-left text-xs font-semibold transition-colors',
                reason === r ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : s.errors.reason_type ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:border-fg')}>
              <BlockIcon reason={r} className="h-5 w-5" />{BLOCK_LABEL[r]}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Photo of the problem" required error={s.errors.photos} hint={mediaHint(form.media)}>
        <PhotoPicker value={photos} onChange={(v) => { setPhotos(v); s.clear('photos'); }} error={s.errors.photos} media={form.media} ariaLabel="Add photo of the problem" />
      </Field>
      <DateField c={c} label="I can finish it by" value={due} onChange={(v) => { setDue(v); s.clear('due_date'); }} error={s.errors.due_date} />
      <Field label="More about it" required={reason === 'other'} error={s.errors.note} hint={reason === 'other' ? undefined : 'Optional'}>
        <textarea rows={2} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); s.clear('note'); }} aria-label="More about it" placeholder="e.g. No mason at site till Friday" className={areaCls(s.errors.note)} />
      </Field>
      <PlaceRow place={place} error={s.errors.geo} />
      <div className="flex flex-wrap items-center justify-end gap-2">
        {s.general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{s.general}</p>}
        <Btn variant="secondary" disabled={s.busy} onClick={onCancel}>Back</Btn>
        <Btn icon={CalendarClock} loading={s.busy} onClick={submit}>Ask for a new date</Btn>
      </div>
    </section>
  );
}

/** "20 Dec → 2 Jan". */
const Move = ({ from, to }: { from: string | null; to: string }) => (
  <p className="flex flex-wrap items-baseline gap-x-2 tabular-nums"><span className="text-sm text-fg-muted line-through">{date(from)}</span><span className="text-lg font-bold text-fg">{date(to)}</span></p>
);

/** The request waiting for an answer: everyone sees what blocks the work; who may answer does it here. */
export function MoreTimeCard({ c, t, place, onDone }: { c: QsCaseDetail; t: QsTimeRequest; place: StepPlace; onDone: (c: QsCaseDetail) => void }) {
  const yes = useStep(onDone, 'New due date set', place);
  const no = useStep(onDone, 'Answer sent. The due date stays', place);
  const back = useStep(onDone, 'Request taken back', place);
  const [due, setDue] = React.useState(dueProblem(t.suggested_due, c) ? '' : t.suggested_due);
  const [declining, setDeclining] = React.useState(false);
  const [note, setNote] = React.useState('');
  const busy = yes.busy || no.busy;
  const words = note.trim() || undefined;
  const approve = () => { const d = dueProblem(due, c); void yes.run(d ? { due_date: d } : {}, (at) => api.decideTime(c.id, { decision: 'approve', due_date: due, note: words, ...at })); };
  const decline = () => void no.run(words ? {} : { note: 'Say why not' }, (at) => api.decideTime(c.id, { decision: 'decline', note: words, ...at }));
  const general = yes.general || no.general || back.general;
  return (
    <section aria-label="Work is blocked" className={cx(box, 'space-y-3')}>
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-fg text-[var(--tt-on-primary)]"><BlockIcon reason={t.reason_type} className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-fg-muted">Work blocked · new date asked</p>
          <h2 className="text-lg font-bold leading-tight text-fg">{BLOCK_LABEL[t.reason_type] || 'Other reason'}</h2>
          {t.note && <p className="mt-1 whitespace-pre-wrap text-sm text-fg">{t.note}</p>}
          <p className="mt-1 text-[11px] text-fg-muted">{t.asked_by?.name || 'Someone'} · {formatDateTime(t.asked_at)}{c.extended_count ? ` · more time given ${c.extended_count} time${c.extended_count === 1 ? '' : 's'} before` : ''}</p>
        </div>
        <div className="shrink-0 text-right"><p className="text-[11px] text-fg-muted">Suggested date</p><Move from={t.due_before} to={t.suggested_due} /></div>
      </div>
      {t.photos.length > 0 && <PhotoGrid photos={t.photos} size="sm" />}
      {c.can.decide_time && (
        <div className="space-y-3 border-t border-line pt-3">
          {!declining && <DateField c={c} label="New due date" value={due} onChange={(v) => { setDue(v); yes.clear('due_date'); }} error={yes.errors.due_date} />}
          <Field label={declining ? 'Why not' : 'Note'} required={declining} error={no.errors.note || yes.errors.note} hint={declining ? undefined : 'Optional'}>
            <input value={note} maxLength={500} onChange={(e) => { setNote(e.target.value); no.clear('note'); }} aria-label={declining ? 'Why not' : 'Note'} className={inputCls(no.errors.note)} />
          </Field>
          <PlaceRow place={place} error={yes.errors.geo || no.errors.geo} />
        </div>
      )}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
        {!c.can.decide_time && !c.can.withdraw_time && <p className="mr-auto text-xs text-fg-muted">Waiting for the person who raised it or an approver to answer.</p>}
        {c.can.withdraw_time && (
          <>
            <p className="mr-auto text-xs text-fg-muted">Waiting for an answer. If the work gets done, submit it below as usual.</p>
            <Btn variant="secondary" loading={back.busy} onClick={() => void back.run({}, (at) => api.withdrawTime(c.id, at))}>Take back</Btn>
          </>
        )}
        {c.can.decide_time && (declining ? (
          <>
            <Btn variant="ghost" disabled={busy} onClick={() => setDeclining(false)}>Back</Btn>
            <Btn variant="danger" icon={X} loading={no.busy} onClick={decline}>Keep {date(c.due_date)}</Btn>
          </>
        ) : (
          <>
            <Btn variant="secondary" icon={X} disabled={busy} onClick={() => setDeclining(true)}>Say no</Btn>
            <Btn icon={Check} loading={yes.busy} onClick={approve}>Set new date</Btn>
          </>
        ))}
      </div>
    </section>
  );
}
