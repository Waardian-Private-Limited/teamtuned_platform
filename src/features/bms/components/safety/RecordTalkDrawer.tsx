'use client';

import React from 'react';
import { Check, Search } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, orgToday } from '@/lib/datetime';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import * as api from '../../api/safety.api';
import type { TalkDetail } from '../../api/safety.api';
import { useStep } from '../billing/parts';
import { SitePicker } from '../commercial/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, More, otherErrors, PickOne } from '../ui';
import { newUuid, uploadFile, useSitePlaces } from './parts';

/** Tick people off a list: search, pick all shown, clear. Red border when it has an error. */
function PeoplePick({ label, people, value, onChange, error, empty }: {
  label: string; people: { id: number; name: string; hint?: string | null }[]; value: number[]; onChange: (v: number[]) => void; error?: string; empty: string;
}) {
  const [q, setQ] = React.useState('');
  const shown = q.trim() ? people.filter((p) => `${p.name} ${p.hint || ''}`.toLowerCase().includes(q.trim().toLowerCase())) : people;
  const picked = new Set(value);
  if (!people.length) return <p className="text-xs text-fg-muted">{empty}</p>;
  return (
    <div className={cx('rounded-lg border', error ? 'border-[var(--tt-danger)]' : 'border-line')}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line/60 p-2">
        {people.length > 8 && (
          <div className="relative min-w-[10rem] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label={`${label}: search`} className={cx(inputCls(), 'h-9 pl-8')} />
          </div>
        )}
        <button type="button" onClick={() => onChange(Array.from(new Set([...value, ...shown.map((p) => p.id)])))} className="h-9 rounded-lg border border-line px-3 text-xs font-semibold text-fg hover:bg-bg-subtle">Pick all{q.trim() ? ' shown' : ''}</button>
        {value.length > 0 && <button type="button" onClick={() => onChange([])} className="h-9 rounded-lg px-3 text-xs font-semibold text-fg-muted hover:bg-bg-subtle hover:text-fg">Clear</button>}
        <span className="ml-auto text-xs font-semibold tabular-nums text-fg">{value.length} picked</span>
      </div>
      <ul role="group" aria-label={label} className="max-h-60 overflow-y-auto p-1">
        {shown.map((p) => {
          const on = picked.has(p.id);
          return (
            <li key={p.id}>
              <button type="button" role="checkbox" aria-checked={on} onClick={() => onChange(on ? value.filter((v) => v !== p.id) : [...value, p.id])}
                className="flex min-h-10 w-full items-center gap-2.5 rounded-md px-2 text-left hover:bg-bg-subtle">
                <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded border', on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line-strong')}>{on && <Check className="h-3.5 w-3.5" />}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-fg">{p.name}</span>
                {p.hint && <span className="shrink-0 truncate text-[11px] text-fg-muted">{p.hint}</span>}
              </button>
            </li>
          );
        })}
        {!shown.length && <li className="px-2 py-3 text-xs text-fg-muted">No one matches.</li>}
      </ul>
    </div>
  );
}

const SHOWN = ['site_id', 'talk_date', 'topic', 'employee_ids', 'labourer_ids', 'attendees', 'others_count', 'party_id', 'location_id', 'photos', 'note'];

/**
 * Record a toolbox talk: site, date (up to 7 days back), topic, who attended (site team and the labourers present that
 * day), how many others, and a photo of the talk.
 */
export function RecordTalkDrawer({ open, defaultSiteId, onClose, onDone }: { open: boolean; defaultSiteId?: number | null; onClose: () => void; onDone: (t: TalkDetail) => void }) {
  const today = orgToday();
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [date, setDate] = React.useState(today);
  const [topic, setTopic] = React.useState<string | null>(null);
  const [employees, setEmployees] = React.useState<number[]>([]);
  const [labourers, setLabourers] = React.useState<number[]>([]);
  const [others, setOthers] = React.useState('0');
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [note, setNote] = React.useState('');
  const [uuid, setUuid] = React.useState<string | undefined>(undefined);
  const s = useStep<TalkDetail>(onDone, '');
  const { reset, setErrors } = s;

  React.useEffect(() => {
    if (!open) return;
    setSiteId(defaultSiteId ?? null); setDate(orgToday()); setTopic(null); setEmployees([]); setLabourers([]); setOthers('0'); setPartyId(null); setLocationId(null);
    setPhotos([]); setNote(''); setUuid(newUuid()); reset();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const { sites, loading: sitesLoading } = useSitePlaces(null);
  const form = useAsync(() => api.talkForm(siteId!, date), [siteId, date], Boolean(open && siteId));
  const f = form.data && siteId ? form.data : null;
  // The labourers present change with the day: keep only those still listed.
  React.useEffect(() => { if (f) setLabourers((cur) => cur.filter((id) => f.labourers.some((l) => l.id === id))); }, [f]);

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const total = employees.length + labourers.length + (Number(others) > 0 ? Number(others) : 0);

  const submit = () => {
    const e: Record<string, string> = {};
    if (!siteId) e.site_id = 'Pick the site';
    if (!topic) e.topic = 'Pick the topic';
    if (!date || date > today) e.talk_date = 'Pick the date (not ahead)';
    else if (date < addDays(today, -7)) e.talk_date = 'Too far back';
    const n = others.trim() === '' ? 0 : Number(others);
    if (!Number.isInteger(n) || n < 0 || n > 2000) e.others_count = 'How many others';
    if (!employees.length && !labourers.length && !(n > 0)) e.attendees = 'Who attended';
    if (!photos.length) e.photos = 'Add a photo of the talk';
    void s.run(e, () => api.recordTalk({
      site_id: siteId!, talk_date: date, topic: topic!, employee_ids: employees, labourer_ids: labourers, others_count: n,
      party_id: partyId, location_id: locationId, photos: toPhotos(photos), note: note.trim() || null, client_uuid: uuid,
    }));
  };

  const e = s.errors;
  const who = e.attendees;
  return (
    <StepDrawer open={open} title="Record toolbox talk" onClose={onClose} busy={s.busy} cta="Save talk" onSubmit={submit} general={s.general || otherErrors(e, (k) => SHOWN.includes(k))}>
      <SitePicker sites={sites} value={siteId} loading={sitesLoading} onChange={(v) => { setSiteId(v); setEmployees([]); setLabourers([]); setPartyId(null); setLocationId(null); clear('site_id'); }} />
      {e.site_id && <p role="alert" className="-mt-3 text-xs font-medium text-[var(--tt-danger)]">{e.site_id}</p>}
      {siteId && (
        <>
          <Field label="Date" required error={e.talk_date} hint="Today, or up to 7 days back.">
            <input type="date" value={date} min={addDays(today, -7)} max={today} onChange={(x) => { setDate(x.target.value); clear('talk_date'); }} aria-label="Date" className={`${inputCls(e.talk_date)} sm:max-w-xs`} />
          </Field>
          {form.loading && !f ? <div className="h-32 animate-pulse rounded-lg bg-bg-subtle" />
            : form.error ? <p className="text-sm text-[var(--tt-danger)]">{form.error}</p>
              : f && (
                <>
                  <Field label="Topic" required error={e.topic}>
                    {f.topics.length ? (
                      <PickOne<string> label="Topic" value={topic} error={e.topic} options={f.topics.map((t) => ({ value: t, label: t }))} onChange={(v) => { setTopic(v); clear('topic'); }} />
                    ) : <p className="text-xs text-fg-muted">No topics are set up. Add them in BMS settings › Registers.</p>}
                  </Field>

                  <Field label={`Site team · ${employees.length}`} error={e.employee_ids}>
                    <PeoplePick label="Site team" people={f.employees} value={employees} error={e.employee_ids || who} empty="No one is in this site's team."
                      onChange={(v) => { setEmployees(v); clear('employee_ids', 'attendees'); }} />
                  </Field>
                  <Field label={`Workers present · ${labourers.length}`} error={e.labourer_ids} hint="From labour attendance of this day.">
                    <PeoplePick label="Workers present" people={f.labourers.map((l) => ({ id: l.id, name: l.name, hint: l.contractor }))} value={labourers} error={e.labourer_ids || who}
                      empty="No workers are marked present at this site on this day." onChange={(v) => { setLabourers(v); clear('labourer_ids', 'attendees'); }} />
                  </Field>
                  <Field label="Others (not listed)" error={e.others_count || who}>
                    <input type="number" min={0} max={2000} step={1} value={others} onChange={(x) => { setOthers(x.target.value); clear('others_count', 'attendees'); }} aria-label="Others (not listed)" className={`${inputCls(e.others_count || who)} sm:max-w-[8rem]`} />
                  </Field>
                  <p className="-mt-3 text-xs text-fg">Total people: <span className="font-bold tabular-nums">{total}</span></p>

                  <Field label="Photo of the talk" required error={e.photos}>
                    <PhotoPicker value={photos} max={6} upload={uploadFile} error={e.photos} ariaLabel="Add talk photo" onChange={(v) => { setPhotos(v); clear('photos'); }} />
                  </Field>

                  <More open={Boolean(e.party_id || e.location_id || e.note)}>
                    {f.contractors.length > 0 && (
                      <Field label="Contractor" error={e.party_id}>
                        <PickOne<number> label="Contractor" value={partyId ?? 0} many={6} error={e.party_id}
                          options={[{ value: 0, label: 'Any' }, ...f.contractors.map((c) => ({ value: c.id, label: c.name }))]} onChange={(v) => setPartyId(v || null)} />
                      </Field>
                    )}
                    {f.places.length > 0 && (
                      <Field label="Tower or area" error={e.location_id}>
                        <PickOne<string> label="Tower or area" value={locationId ?? ''} error={e.location_id}
                          options={[{ value: '', label: 'Whole site' }, ...f.places.map((p) => ({ value: p.id, label: p.name }))]} onChange={(v) => setLocationId(v || null)} />
                      </Field>
                    )}
                    <Field label="Note" error={e.note}>
                      <textarea rows={2} maxLength={1000} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
                    </Field>
                  </More>
                </>
              )}
        </>
      )}
    </StepDrawer>
  );
}
