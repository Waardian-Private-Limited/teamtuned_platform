'use client';

import React from 'react';
import { Minus } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import * as api from '../../api/safety.api';
import type { CheckAnswer, PermitAnswer, PermitDetail, PermitFormType } from '../../api/safety.api';
import type { ChecklistItem } from '../../api/setup.api';
import { useStep } from '../billing/parts';
import { SitePicker } from '../commercial/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, fromLocalInput, More, otherErrors, PickOne, toLocalInput } from '../ui';
import { CheckButtons, newUuid, uploadFile, useSitePlaces } from './parts';

type Item = ChecklistItem & { id: string };
/** One checklist point as the asker fills it. */
interface Draft { answer: CheckAnswer | null; value: string; text: string; remark: string; photos: QsPhoto[] }
const blank = (): Draft => ({ answer: null, value: '', text: '', remark: '', photos: [] });
const inRange = (it: Item, v: number) => (it.min === null || it.min === undefined || v >= it.min) && (it.max === null || it.max === undefined || v <= it.max);

/** The answer the server will judge: a number out of range is Not OK; a written answer or a photo is OK. */
function effective(it: Item, d: Draft): CheckAnswer | null {
  if (d.answer === 'na') return 'na';
  if (it.type === 'check') return d.answer;
  if (it.type === 'number') { const v = d.value.trim() === '' ? NaN : Number(d.value); return Number.isFinite(v) ? (inRange(it, v) ? 'ok' : 'not_ok') : null; }
  if (it.type === 'text') return d.text.trim() ? 'ok' : null;
  return 'ok';
}

/** Checks as the server does: every point answered, none Not OK, photos where the point asks for one. */
function checkAnswers(items: Item[], drafts: Record<string, Draft>): Record<string, string> {
  const e: Record<string, string> = {};
  for (const it of items) {
    const d = drafts[it.id] || blank();
    const a = effective(it, d);
    const at = (f: string) => `answers.${it.id}.${f}`;
    if (it.type === 'number' && a === null) e[at('value')] = 'Write the measured value';
    else if (it.type === 'text' && a === null) e[at('text')] = 'Write the answer';
    else if (a === null) e[at('answer')] = 'Pick OK, Not OK or Not needed';
    else if (a === 'not_ok') e[at(it.type === 'number' ? 'value' : 'answer')] = 'Make this safe first';
    if (a !== 'na' && a !== null && it.photo === 'always' && !d.photos.length) e[at('photos')] = 'Add a photo';
  }
  return e;
}

const rangeText = (it: Item) => {
  const u = it.unit ? ` ${it.unit}` : '';
  if (it.min !== null && it.min !== undefined && it.max !== null && it.max !== undefined) return `${it.min} to ${it.max}${u}`;
  if (it.min !== null && it.min !== undefined) return `At least ${it.min}${u}`;
  if (it.max !== null && it.max !== undefined) return `At most ${it.max}${u}`;
  return '';
};

function NotNeeded({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={() => onChange(!on)}
      className={cx('inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border px-3 text-xs font-bold', on ? 'border-fg bg-bg-subtle text-fg' : 'border-line text-fg-muted hover:bg-bg-subtle')}>
      <Minus className="h-3.5 w-3.5" />Not needed
    </button>
  );
}

/** One point of the safety checklist: the answer (by its kind), a remark, and photos when it asks for them. */
function CheckPoint({ it, d, errors, onChange }: { it: Item; d: Draft; errors: Record<string, string>; onChange: (p: Partial<Draft>) => void }) {
  const at = (f: string) => errors[`answers.${it.id}.${f}`];
  const na = d.answer === 'na';
  const a = effective(it, d);
  const hasErr = ['answer', 'value', 'text', 'remark', 'photos'].some((f) => at(f));
  return (
    <li id={`ptw-${it.id}`} className={cx('space-y-2 rounded-lg border p-3', hasErr ? 'border-[var(--tt-danger)]/60' : 'border-line')}>
      <p className="text-sm font-semibold text-fg">{it.text}</p>
      {it.help && <p className="text-[11px] text-fg-muted">{it.help}</p>}
      {it.type === 'check' && <CheckButtons label={it.text} value={d.answer} error={at('answer')} onChange={(answer) => onChange({ answer })} />}
      {it.type === 'number' && (
        <div className="flex items-center gap-2">
          <input type="number" step="any" inputMode="decimal" disabled={na} value={d.value} aria-label={it.text} aria-invalid={Boolean(at('value'))} placeholder={rangeText(it) || 'Value'}
            onChange={(e) => onChange({ value: e.target.value })} className={cx(inputCls(at('value')), 'sm:max-w-[12rem]')} />
          {it.unit && <span className="text-xs text-fg-muted">{it.unit}</span>}
          <NotNeeded on={na} onChange={(v) => onChange({ answer: v ? 'na' : null })} />
        </div>
      )}
      {it.type === 'text' && (
        <div className="flex items-center gap-2">
          <input disabled={na} value={d.text} maxLength={500} aria-label={it.text} aria-invalid={Boolean(at('text'))} onChange={(e) => onChange({ text: e.target.value })} className={inputCls(at('text'))} />
          <NotNeeded on={na} onChange={(v) => onChange({ answer: v ? 'na' : null })} />
        </div>
      )}
      {it.type === 'photo' && <NotNeeded on={na} onChange={(v) => onChange({ answer: v ? 'na' : null })} />}
      {(at('answer') || at('value') || at('text')) && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{at('answer') || at('value') || at('text')}</p>}
      {it.type === 'number' && rangeText(it) && !at('value') && <p className="text-[11px] text-fg-muted">Allowed: {rangeText(it)}</p>}
      {a === 'not_ok' && (
        <Field label="What is wrong" error={at('remark')}>
          <input value={d.remark} maxLength={500} aria-label={`${it.text}: what is wrong`} onChange={(e) => onChange({ remark: e.target.value })} className={inputCls(at('remark'))} />
        </Field>
      )}
      {!na && (it.type === 'photo' || it.photo === 'always') && (
        <Field label="Photo" required error={at('photos')}>
          <PhotoPicker value={d.photos} max={4} upload={uploadFile} error={at('photos')} ariaLabel={`${it.text}: add photo`} onChange={(photos) => onChange({ photos })} />
        </Field>
      )}
    </li>
  );
}

const HOUR = 3600000;
/** Quick windows up to the type's longest. */
const lengths = (max: number) => Array.from(new Set([2, 4, 8, 12, 24, max].filter((h) => h <= max))).sort((a, b) => a - b);

const SHOWN = ['site_id', 'type_code', 'location_id', 'level', 'zone', 'work', 'party_id', 'workers', 'valid_from', 'valid_to', 'photos'];

/**
 * Ask for a permit to work: site, permit type, place (a tower, a level or a pour), the work, contractor and workers, the
 * time window (at most the type's hours), the type's safety checklist (every point OK or Not needed) and photos.
 * It goes for approval at once.
 */
export function AskPermitDrawer({ open, defaultSiteId, onClose, onDone }: { open: boolean; defaultSiteId?: number | null; onClose: () => void; onDone: (p: PermitDetail) => void }) {
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [typeCode, setTypeCode] = React.useState<string | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [level, setLevel] = React.useState<string>('');
  const [zone, setZone] = React.useState<string>('');
  const [work, setWork] = React.useState('');
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [workers, setWorkers] = React.useState('1');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [drafts, setDrafts] = React.useState<Record<string, Draft>>({});
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [uuid, setUuid] = React.useState<string | undefined>(undefined);
  const s = useStep<PermitDetail>(onDone, '');
  const { reset, setErrors } = s;

  React.useEffect(() => {
    if (!open) return;
    setSiteId(defaultSiteId ?? null); setTypeCode(null); setLocationId(null); setLevel(''); setZone(''); setWork(''); setPartyId(null); setWorkers('1');
    setFrom(toLocalInput(new Date())); setTo(''); setDrafts({}); setPhotos([]); setUuid(newUuid()); reset();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const { sites, loading: sitesLoading } = useSitePlaces(null);
  const form = useAsync(() => api.permitForm(siteId!), [siteId], Boolean(open && siteId));
  const f = form.data && siteId ? form.data : null;
  const type: PermitFormType | null = f?.types.find((t) => t.code === typeCode) || null;
  const items = (type?.checklist?.items || []).filter((it): it is Item => Boolean(it.id));
  const loc = f?.places.find((p) => p.id === locationId) || null;
  const lv = loc?.levels.find((l) => l.name === level) || null;
  React.useEffect(() => { if (f && f.types.length === 1 && !typeCode) setTypeCode(f.types[0].code); }, [f, typeCode]);
  React.useEffect(() => { if (f && f.places.length === 1 && !locationId) setLocationId(f.places[0].id); }, [f, locationId]);

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const setDraft = (id: string, p: Partial<Draft>) => {
    setDrafts((cur) => ({ ...cur, [id]: { ...(cur[id] || blank()), ...p } }));
    const next = { ...(drafts[id] || blank()), ...p };
    const it = items.find((x) => x.id === id);
    // Not OK shows at once: the permit cannot be asked until the point is made safe.
    setErrors((e) => {
      const rest = dropErrors(e, `answers.${id}`);
      if (it && effective(it, next) === 'not_ok') rest[`answers.${id}.${it.type === 'number' ? 'value' : 'answer'}`] = 'Make this safe first';
      return rest;
    });
  };
  const setLength = (h: number) => {
    const start = fromLocalInput(from) ? new Date(fromLocalInput(from)!) : new Date();
    setTo(toLocalInput(new Date(start.getTime() + h * HOUR)));
    clear('valid_to');
  };

  const submit = () => {
    const e: Record<string, string> = {};
    if (!siteId) e.site_id = 'Pick the site';
    if (!type) e.type_code = 'Pick the permit';
    if (!loc) e.location_id = 'Pick the tower or area';
    if (!work.trim()) e.work = 'Say what work will be done';
    const n = Number(workers);
    if (!Number.isInteger(n) || n < 1 || n > 500) e.workers = 'How many workers';
    const vf = fromLocalInput(from);
    const vt = fromLocalInput(to);
    if (!vf) e.valid_from = 'Pick the start time';
    else if (new Date(vf).getTime() < Date.now() - HOUR) e.valid_from = 'Pick the start time (not in the past)';
    if (!vt) e.valid_to = 'Pick when it ends';
    else if (vf && new Date(vt) <= new Date(vf)) e.valid_to = 'Must be after the start';
    else if (vf && type && new Date(vt).getTime() - new Date(vf).getTime() > type.max_hours * HOUR) e.valid_to = `At most ${type.max_hours} hours`;
    Object.assign(e, checkAnswers(items, drafts));
    if (Object.keys(e).some((k) => k.startsWith('answers.'))) {
      const first = Object.keys(e).find((k) => k.startsWith('answers.'))!.split('.')[1];
      document.getElementById(`ptw-${first}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    const answers: PermitAnswer[] = items.map((it) => {
      const d = drafts[it.id] || blank();
      const a = effective(it, d);
      return {
        item_id: it.id, answer: a,
        ...(it.type === 'number' && a !== 'na' ? { value: Number(d.value) } : {}),
        ...(it.type === 'text' && a !== 'na' ? { text: d.text.trim() } : {}),
        remark: d.remark.trim() || null, photos: toPhotos(d.photos),
      };
    });
    void s.run(e, () => api.askPermit({
      site_id: siteId!, type_code: type!.code, location_id: loc!.id, level: level || null, zone: zone || null, work: work.trim(), party_id: partyId,
      workers: n, valid_from: vf, valid_to: vt!, answers, photos: toPhotos(photos), client_uuid: uuid,
    }));
  };

  const e = s.errors;
  const shown = (k: string) => SHOWN.includes(k) || k.startsWith('answers.');
  return (
    <StepDrawer open={open} title="Ask for a permit" onClose={onClose} busy={s.busy} cta="Send for approval" onSubmit={submit} general={s.general || otherErrors(e, shown)}>
      <SitePicker sites={sites} value={siteId} loading={sitesLoading} onChange={(v) => { setSiteId(v); setTypeCode(null); setLocationId(null); setLevel(''); setZone(''); setPartyId(null); setDrafts({}); clear('site_id'); }} />
      {e.site_id && <p role="alert" className="-mt-3 text-xs font-medium text-[var(--tt-danger)]">{e.site_id}</p>}
      {siteId && (form.loading && !f ? <div className="h-24 animate-pulse rounded-lg bg-bg-subtle" />
        : form.error ? <p className="text-sm text-[var(--tt-danger)]">{form.error}</p>
          : f && (
            <>
              <Field label="Permit" required error={e.type_code} hint={type ? `At most ${type.max_hours} hours${type.checklist ? ` · checklist: ${type.checklist.name}` : ''}` : undefined}>
                {f.types.length ? (
                  <PickOne<string> label="Permit" value={typeCode} error={e.type_code} options={f.types.map((t) => ({ value: t.code, label: t.name }))}
                    onChange={(v) => { setTypeCode(v); setDrafts({}); setErrors((x) => dropErrors(x, 'type_code', 'answers', 'valid_to')); }} />
                ) : <p className="text-xs text-fg-muted">No permits are set up. Add them in BMS settings › Registers.</p>}
              </Field>

              <Field label="Tower or area" required error={e.location_id}>
                {f.places.length ? (
                  <PickOne<string> label="Tower or area" value={locationId} error={e.location_id} options={f.places.map((p) => ({ value: p.id, label: p.name }))}
                    onChange={(v) => { setLocationId(v); setLevel(''); setZone(''); clear('location_id', 'level', 'zone'); }} />
                ) : <p className="text-xs text-fg-muted">This site has no towers or areas yet. Add them in BMS settings › Site setup.</p>}
              </Field>
              {loc && loc.levels.length > 0 && (
                <Field label="Level" error={e.level} hint="Whole tower: the permit covers every level.">
                  <PickOne<string> label="Level" value={level} many={20} placeholder="Whole tower" error={e.level}
                    options={[{ value: '', label: 'Whole tower' }, ...loc.levels.map((l) => ({ value: l.name, label: l.name }))]} onChange={(v) => { setLevel(v); setZone(''); clear('level', 'zone'); }} />
                </Field>
              )}
              {lv && lv.zones.length > 0 && (
                <Field label="Pour" error={e.zone}>
                  <PickOne<string> label="Pour" value={zone} placeholder="Whole level" error={e.zone}
                    options={[{ value: '', label: 'Whole level' }, ...lv.zones.map((z) => ({ value: z, label: z }))]} onChange={(v) => { setZone(v); clear('zone'); }} />
                </Field>
              )}

              <Field label="Work" required error={e.work}>
                <textarea rows={2} maxLength={1000} value={work} onChange={(x) => { setWork(x.target.value); clear('work'); }} aria-label="Work" placeholder="Slab 1 edge shuttering" className={areaCls(e.work)} />
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Starts" required error={e.valid_from}>
                  <input type="datetime-local" value={from} onChange={(x) => { setFrom(x.target.value); clear('valid_from', 'valid_to'); }} aria-label="Starts" className={inputCls(e.valid_from)} />
                </Field>
                <Field label="Ends" required error={e.valid_to}>
                  <input type="datetime-local" value={to} min={from || undefined} onChange={(x) => { setTo(x.target.value); clear('valid_to'); }} aria-label="Ends" className={inputCls(e.valid_to)} />
                </Field>
              </div>
              {type && (
                <div className="-mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-fg-muted">For</span>
                  {lengths(type.max_hours).map((h) => (
                    <button key={h} type="button" onClick={() => setLength(h)} className="inline-flex min-h-8 items-center rounded-full border border-line px-3 text-xs font-semibold text-fg hover:bg-bg-subtle">{h} h</button>
                  ))}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Workers" required error={e.workers}>
                  <input type="number" min={1} max={500} step={1} value={workers} onChange={(x) => { setWorkers(x.target.value); clear('workers'); }} aria-label="Workers" className={cx(inputCls(e.workers), 'sm:max-w-[8rem]')} />
                </Field>
                {f.contractors.length > 0 && (
                  <Field label="Contractor" error={e.party_id}>
                    <PickOne<number> label="Contractor" value={partyId ?? 0} many={6} placeholder="Own team" error={e.party_id}
                      options={[{ value: 0, label: 'Own team' }, ...f.contractors.map((c) => ({ value: c.id, label: c.name }))]} onChange={(v) => { setPartyId(v || null); clear('party_id'); }} />
                  </Field>
                )}
              </div>

              {type?.checklist && items.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-fg sm:text-[13px]">{type.checklist.name} <span className="font-normal text-fg-muted">· every point OK or Not needed</span></p>
                  <ol className="space-y-2">
                    {items.map((it) => <CheckPoint key={it.id} it={it} d={drafts[it.id] || blank()} errors={e} onChange={(p) => setDraft(it.id, p)} />)}
                  </ol>
                </div>
              )}

              <More label="Photos" open={Boolean(e.photos)}>
                <Field label="Photos" error={e.photos}>
                  <PhotoPicker value={photos} max={6} upload={uploadFile} error={e.photos} ariaLabel="Add permit photo" onChange={setPhotos} />
                </Field>
              </More>
            </>
          ))}
    </StepDrawer>
  );
}
