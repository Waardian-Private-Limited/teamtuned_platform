'use client';

import React from 'react';
import { Camera, Check, Minus, Send, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls, PeoplePicker, PhotoPicker, PlaceRow } from '@/features/quality-safety/components/parts';
import { MAX_ASSIGNEES } from '@/features/quality-safety/constants/qs.constants';
import type { StepPlace } from '@/features/quality-safety/hooks/useStepPlace';
import type { QsPhoto, Ref } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/inspections.api';
import type { Answer, AnswerBody, InspectionDetail } from '../../api/inspections.api';
import type { ChecklistItem } from '../../api/setup.api';
import { dropErrors, otherErrors } from '../ui';
import { rangeText } from './AnswersView';

const MAX_PHOTOS = 6;
const upload = (f: File) => api.upload(f);

/** One item as the inspector fills it. `answer` is picked for checks; `na` marks the other kinds not applicable. */
interface Draft { answer: Answer | null; na: boolean; value: string; text: string; remark: string; photos: QsPhoto[]; morePhoto: boolean }
const blank = (): Draft => ({ answer: null, na: false, value: '', text: '', remark: '', photos: [], morePhoto: false });

const num = (v: string) => (v.trim() === '' ? null : Number(v));
const inRange = (it: ChecklistItem, v: number) => (it.min === null || it.min === undefined || v >= it.min) && (it.max === null || it.max === undefined || v <= it.max);

/** The answer the server will judge: a number out of range is Not OK whatever is picked. */
function effective(it: ChecklistItem, d: Draft): Answer | null {
  if (it.type === 'check') return d.answer;
  if (d.na) return 'na';
  if (it.type === 'number') { const v = num(d.value); return v === null || !Number.isFinite(v) ? null : inRange(it, v) ? 'ok' : 'not_ok'; }
  return 'ok';
}
const needsPhoto = (it: ChecklistItem, a: Answer | null) => a !== 'na' && a !== null && (it.photo === 'always' || (it.photo === 'not_ok' && a === 'not_ok'));

/**
 * Checks as the server does (ChecklistRules.judge), keyed `answers.<item_id>.<field>`. `people` gives who fixes a Not OK
 * item's case, or null when the checklist raises none.
 */
function check(items: ChecklistItem[], drafts: Record<string, Draft>, photos: QsPhoto[], minPhotos: number, people: (id: string) => Ref[] | null, caseWord: string): Record<string, string> {
  const e: Record<string, string> = {};
  let total = photos.length;
  for (const it of items) {
    const d = drafts[it.id!] || blank();
    const a = effective(it, d);
    const at = (f: string) => `answers.${it.id}.${f}`;
    total += d.photos.length;
    if (it.type === 'number' && !d.na && a === null) e[at('value')] = 'Write the measured value';
    else if (it.type === 'text' && !d.na && !d.text.trim()) e[at('text')] = 'Write the answer';
    else if (it.type === 'check' && !a) e[at('answer')] = 'Pick OK, Not OK or N.A.';
    if (a === 'not_ok' && !d.remark.trim()) e[at('remark')] = 'Say what is wrong';
    if (needsPhoto(it, a) && !d.photos.length) e[at('photos')] = 'Add a photo';
    const who = a === 'not_ok' ? people(it.id!) : null;
    if (who && !who.length) e[at('ncr_assignees')] = `Pick who fixes the ${caseWord}`;
    else if (who && who.length > MAX_ASSIGNEES) e[at('ncr_assignees')] = `Assign at most ${MAX_ASSIGNEES} people`;
  }
  if (total < minPhotos) e.photos = `Add at least ${minPhotos} photo${minPhotos === 1 ? '' : 's'}`;
  return e;
}

/** Big answer buttons. */
function AnswerButtons({ value, onChange, error, label }: { value: Answer | null; onChange: (v: Answer) => void; error?: string; label: string }) {
  const opts: { v: Answer; t: string; Icon: typeof Check }[] = [{ v: 'ok', t: 'OK', Icon: Check }, { v: 'not_ok', t: 'Not OK', Icon: X }, { v: 'na', t: 'N.A.', Icon: Minus }];
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={Boolean(error)} className="grid grid-cols-3 gap-2">
      {opts.map(({ v, t, Icon }) => {
        const on = value === v;
        return (
          <button key={v} type="button" role="radio" aria-checked={on} onClick={() => onChange(v)}
            className={cx('flex h-12 items-center justify-center gap-1.5 rounded-lg border text-sm font-bold transition-colors',
              on && v === 'ok' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
              on && v === 'not_ok' && 'border-[var(--tt-danger)] bg-[var(--tt-danger)] text-white',
              on && v === 'na' && 'border-fg bg-bg-subtle text-fg',
              !on && (error ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:bg-bg-subtle'))}>
            <Icon className="h-4 w-4" />{t}
          </button>
        );
      })}
    </div>
  );
}

function NaToggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)}
      className={cx('inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-bold', on ? 'border-fg bg-bg-subtle text-fg' : 'border-line text-fg-muted hover:bg-bg-subtle')}>
      <Minus className="h-3.5 w-3.5" />N.A.
    </button>
  );
}

/**
 * The inspector's form: every check of the checklist with big OK / Not OK / N.A. buttons, measured values with their
 * allowed range, a remark and photo on each Not OK, photo checks, overall photos and a note. A Not OK on a check that
 * stops the work rejects the inspection; other Not OKs go on with comments (and NCRs when the checklist raises them).
 */
export function InspectForm({ ins, place, onDone }: { ins: InspectionDetail; place: StepPlace; onDone: (d: InspectionDetail) => void }) {
  const items = (ins.checklist?.items || []).filter((it): it is ChecklistItem & { id: string } => Boolean(it.id));
  const minPhotos = ins.checklist?.min_photos || 0;
  // After a send back: answers that were fine last round are filled in again; Not OK checks and photos start empty, so
  // only what was wrong is checked again.
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>(() => {
    const last = ins.rounds[ins.rounds.length - 1];
    if (!last) return {};
    const types = new Map(items.map((it) => [it.id, it.type]));
    return Object.fromEntries(last.answers.filter((a) => a.answer !== 'not_ok' && types.has(a.item_id) && types.get(a.item_id) !== 'photo').map((a) => [a.item_id, {
      // Checks keep N.A. as their answer; number and text items mark it with the N.A. toggle.
      ...blank(), answer: types.get(a.item_id) === 'check' ? a.answer : null, na: types.get(a.item_id) !== 'check' && a.answer === 'na', value: a.value === null ? '' : String(a.value), text: a.text || '',
    }]));
  });
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [note, setNote] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  // Who fixes each Not OK item's case, by item. Kept when the item goes back to OK / N.A., so toggling back restores them.
  const [people, setPeople] = React.useState<Record<string, Ref[]>>({});
  // The server asked for people the form did not foresee (checklist raises cases): show the pickers until it is sent.
  const [serverAsked, setServerAsked] = React.useState(false);

  const d = (id: string) => drafts[id] || blank();
  const failing = items.filter((it) => effective(it, d(it.id)) === 'not_ok');
  const stops = failing.some((it) => it.major);
  // A checklist that raises NCRs on fail needs who fixes each Not OK check (each one is its own case).
  const raises = Boolean(ins.checklist?.ncr_on_fail) || serverAsked;
  const caseWord = ins.part === 'safety' ? 'safety observation' : 'NCR';
  const peopleOf = (id: string) => people[id] || [];

  const set = (id: string, patch: Partial<Draft>) => {
    const it = items.find((x) => x.id === id);
    const next = { ...d(id), ...patch };
    const nowFails = Boolean(it) && effective(it!, next) === 'not_ok';
    setDrafts((cur) => ({ ...cur, [id]: { ...(cur[id] || blank()), ...patch } }));
    setErrors((e) => {
      // Who fixes it keeps its own error while the item stays Not OK; other edits of the item clear the rest.
      const keep = nowFails ? e[`answers.${id}.ncr_assignees`] : undefined;
      const out = dropErrors(e, `answers.${id}`, 'photos');
      return keep ? { ...out, [`answers.${id}.ncr_assignees`]: keep } : out;
    });
    // A newly Not OK item starts with the people of the first Not OK item that has some (they can be changed).
    if (raises && nowFails && people[id] === undefined) {
      const from = failing.find((f) => f.id !== id && peopleOf(f.id).length);
      if (from) setPeople((cur) => (cur[id] === undefined ? { ...cur, [id]: peopleOf(from.id) } : cur));
    }
  };
  const setWho = (id: string, v: Ref[]) => {
    setPeople((cur) => ({ ...cur, [id]: v }));
    setErrors((e) => dropErrors(e, `answers.${id}.ncr_assignees`));
  };
  const answered = items.filter((it) => effective(it, d(it.id)) !== null && !(it.type === 'text' && !d(it.id).na && !d(it.id).text.trim())).length;

  async function submit() {
    setGeneral('');
    const local = check(items, drafts, photos, minPhotos, (id) => (raises ? peopleOf(id) : null), caseWord);
    setErrors(local);
    if (Object.keys(local).length) {
      const first = Object.keys(local)[0];
      document.getElementById(`ins-${first.split('.')[1] || 'photos'}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setBusy(true);
    try {
      const { place: at, missing } = await place.take();
      if (missing) { setErrors({ geo: place.error || 'Turn on location and try again' }); return; }
      const answers: AnswerBody[] = items.map((it) => {
        const x = d(it.id);
        const a = effective(it, x);
        return {
          item_id: it.id, answer: a,
          ...(it.type === 'number' && a !== 'na' ? { value: num(x.value) } : {}),
          ...(it.type === 'text' && a !== 'na' ? { text: x.text.trim() } : {}),
          remark: x.remark.trim() || null, photos: a === 'na' ? [] : toPhotos(x.photos),
          ...(raises && a === 'not_ok' ? { ncr_assignees: peopleOf(it.id).map((p) => p.id) } : {}),
        };
      });
      const out = await api.submit(ins.id, { answers, photos: toPhotos(photos), note: note.trim() || null, ...at });
      showSuccess(out.status === 'rejected' ? `${out.number} rejected: a check that stops the work is Not OK` : `${out.number} sent for approval`);
      onDone(out);
    } catch (e) {
      const f = fieldErrorsOf(e);
      if (Object.keys(f.fields).some((k) => /^answers\.[^.]+\.ncr_assignees$/.test(k))) setServerAsked(true);
      setErrors(f.fields); setGeneral(f.general);
      const first = Object.keys(f.fields).find((k) => k.startsWith('answers.'));
      if (first) document.getElementById(`ins-${first.split('.')[1]}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } finally { setBusy(false); }
  }

  const err = (id: string, f: string) => errors[`answers.${id}.${f}`];
  const rest = general || otherErrors(errors, (k) => k.startsWith('answers.') || k === 'photos' || k === 'geo');

  return (
    <section id="ins-step" className="space-y-4 rounded-xl border-2 border-fg bg-surface p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-fg sm:text-base">Inspect</h2>
          <p className="text-[11px] text-fg-muted">{ins.checklist?.name} · version {ins.checklist?.version} · {answered} of {items.length} answered</p>
        </div>
      </div>

      <ol className="space-y-3">
        {items.map((it, i) => {
          const x = d(it.id);
          const a = effective(it, x);
          const photoNeeded = needsPhoto(it, a);
          const showPhotos = a !== 'na' && it.photo !== 'never' && (photoNeeded || it.type === 'photo' || x.morePhoto || x.photos.length > 0);
          const range = rangeText(it);
          const bad = Object.keys(errors).some((k) => k.startsWith(`answers.${it.id}.`));
          const whoErr = err(it.id, 'ncr_assignees');
          const who = peopleOf(it.id);
          const askWho = a === 'not_ok' && (raises || Boolean(whoErr));
          return (
            <li key={it.id} id={`ins-${it.id}`} className={cx('space-y-3 rounded-lg border p-3', bad ? 'border-[var(--tt-danger)]' : a === 'not_ok' ? 'border-[var(--tt-danger)]/50' : 'border-line')}>
              <div>
                <p className="text-sm font-semibold text-fg"><span className="mr-1.5 text-fg-muted">{i + 1}.</span>{it.text}</p>
                {(it.major || it.help) && (
                  <p className="mt-0.5 text-[11px] text-fg-muted">{[it.major && 'Not OK stops the work', it.help].filter(Boolean).join(' · ')}</p>
                )}
              </div>

              {it.type === 'check' && (
                <Field label="Answer" error={err(it.id, 'answer')}>
                  <AnswerButtons label={`Answer ${i + 1}`} value={x.answer} error={err(it.id, 'answer')} onChange={(answer) => set(it.id, { answer })} />
                </Field>
              )}
              {it.type === 'number' && (
                <Field label={`Measured value${it.unit ? ` (${it.unit})` : ''}`} error={err(it.id, 'value')} hint={range ? `${range.charAt(0).toUpperCase()}${range.slice(1)}` : undefined}>
                  <div className="flex items-center gap-2">
                    <input type="number" inputMode="decimal" step="any" value={x.value} disabled={x.na} onChange={(e) => set(it.id, { value: e.target.value })} aria-label={`Value ${i + 1}`}
                      aria-invalid={Boolean(err(it.id, 'value'))} className={cx(inputCls(err(it.id, 'value')), 'h-12 max-w-[10rem] text-base')} />
                    {it.unit && <span className="text-sm text-fg-muted">{it.unit}</span>}
                    <NaToggle on={x.na} onChange={(na) => set(it.id, { na })} />
                  </div>
                  {a === 'not_ok' && <p className="mt-1 text-xs font-semibold text-[var(--tt-danger)]">Outside the allowed range: Not OK</p>}
                  {a === 'ok' && range && <p className="mt-1 text-xs font-semibold text-fg">In range: OK</p>}
                </Field>
              )}
              {it.type === 'text' && (
                <Field label="Answer" error={err(it.id, 'text')}>
                  <div className="flex items-start gap-2">
                    <textarea rows={2} maxLength={500} value={x.text} disabled={x.na} onChange={(e) => set(it.id, { text: e.target.value })} aria-label={`Answer ${i + 1}`} className={areaCls(err(it.id, 'text'))} />
                    <NaToggle on={x.na} onChange={(na) => set(it.id, { na })} />
                  </div>
                </Field>
              )}
              {it.type === 'photo' && (
                <div className="flex justify-end"><NaToggle on={x.na} onChange={(na) => set(it.id, { na })} /></div>
              )}

              {a === 'not_ok' && (
                <Field label="What is wrong" required error={err(it.id, 'remark')}>
                  <input value={x.remark} maxLength={500} onChange={(e) => set(it.id, { remark: e.target.value })} aria-label={`Remark ${i + 1}`} placeholder="e.g. Cover blocks missing at grid C4" className={cx(inputCls(err(it.id, 'remark')), 'h-11')} />
                </Field>
              )}
              {showPhotos ? (
                <Field label={photoNeeded || it.type === 'photo' ? 'Photo' : 'Photo (optional)'} required={photoNeeded} error={err(it.id, 'photos')}>
                  <PhotoPicker value={x.photos} max={MAX_PHOTOS} upload={upload} accept="image/jpeg,image/png" error={err(it.id, 'photos')} ariaLabel={`Photo ${i + 1}`} onChange={(v) => set(it.id, { photos: v })} />
                </Field>
              ) : a !== 'na' && it.photo !== 'never' && (
                <button type="button" onClick={() => set(it.id, { morePhoto: true })} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-fg-muted hover:text-fg"><Camera className="h-3.5 w-3.5" />Add a photo</button>
              )}
              {askWho && (
                <Field label={`Assign ${caseWord} to`} required error={whoErr}
                  hint={who.length > 1 ? 'Any one of them can fix it. The first is the lead.' : `Who fixes this? This Not OK raises its own ${caseWord}.`}>
                  <PeoplePicker ariaLabel={`Assign ${caseWord} for check ${i + 1} to`} placeholder="Pick who fixes it" value={who} siteId={ins.site.id} max={MAX_ASSIGNEES} error={whoErr}
                    onChange={(v) => setWho(it.id, v)} />
                </Field>
              )}
            </li>
          );
        })}
      </ol>

      <div id="ins-photos" className="space-y-4 border-t border-line pt-4">
        <Field label={minPhotos ? `Photos of the work (at least ${minPhotos} in all)` : 'Photos of the work'} error={errors.photos}>
          <PhotoPicker value={photos} max={MAX_PHOTOS} upload={upload} accept="image/jpeg,image/png" error={errors.photos} ariaLabel="Photo of the work" onChange={(v) => { setPhotos(v); setErrors((e) => dropErrors(e, 'photos')); }} />
        </Field>
        <Field label="Note">
          <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" placeholder="Optional" className={areaCls()} />
        </Field>
        <PlaceRow place={place} error={errors.geo} />
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-4">
        {rest ? <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>
          : Object.keys(errors).length > 0 ? <p className="mr-auto text-xs font-medium text-[var(--tt-danger)]">Some answers are missing. They are marked in red.</p>
            : failing.length > 0 && <p className="mr-auto text-xs font-semibold text-fg">{failing.length} Not OK{stops ? ': this will reject the inspection' : ': it goes for approval with comments'}</p>}
        <Btn icon={Send} loading={busy} onClick={submit} className="h-11 px-5">Submit</Btn>
      </div>
    </section>
  );
}
