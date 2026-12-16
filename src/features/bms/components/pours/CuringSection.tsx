'use client';

import React from 'react';
import { Check, Droplets } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, orgDateOf, orgToday } from '@/lib/datetime';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls, PhotoGrid, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { shortDate, toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/concrete.api';
import { upload } from '../../api/inspections.api';
import type { CuringMethod, PourDetail } from '../../api/concrete.api';
import { METHOD_LABEL } from '../../constants/concrete.constants';
import { otherErrors, PickOne } from '../ui';
import { Box, StepDrawer, useRun } from './parts';

const uploadFile = (f: File) => upload(f);
const METHODS = Object.keys(METHOD_LABEL) as CuringMethod[];

function LogDrawer({ open, pour, onClose, onDone }: { open: boolean; pour: PourDetail; onClose: () => void; onDone: (d: PourDetail) => void }) {
  const s = useRun(onDone, 'Curing logged');
  const [date, setDate] = React.useState('');
  const [method, setMethod] = React.useState<CuringMethod | null>(null);
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [note, setNote] = React.useState('');
  const { reset } = s;
  const lastMethod = pour.curing.logs[pour.curing.logs.length - 1]?.method ?? null;
  React.useEffect(() => { if (open) { setDate(orgToday()); setMethod(lastMethod); setPhotos([]); setNote(''); reset(); } }, [open, lastMethod, reset]);
  const e = s.errors;
  const day = orgDateOf(pour.started_at);
  return (
    <StepDrawer open={open} title="Log curing" onClose={onClose} busy={s.busy} cta="Save" general={s.general || otherErrors(e, (k) => ['date', 'method', 'photos', 'note'].includes(k))}
      onSubmit={() => void s.run(method ? {} : { method: 'Pick how it was cured' },
        () => api.logCuring(pour.id, { date: date || null, method: method!, photos: toPhotos(photos), note: note.trim() || null }))}>
      <Field label="Date" error={e.date} hint="Logging the same day again replaces it.">
        <input type="date" value={date} min={addDays(day, 1)} max={orgToday()} onChange={(x) => setDate(x.target.value)} aria-label="Curing date" className={`${inputCls(e.date)} sm:max-w-xs`} />
      </Field>
      <Field label="How" required error={e.method}>
        <PickOne<CuringMethod> label="Curing method" value={method} error={e.method} options={METHODS.map((m) => ({ value: m, label: METHOD_LABEL[m] }))} onChange={setMethod} />
      </Field>
      <Field label="Photo" error={e.photos}>
        <PhotoPicker value={photos} max={4} upload={uploadFile} error={e.photos} ariaLabel="Add curing photo" onChange={setPhotos} />
      </Field>
      <Field label="Note" error={e.note}>
        <textarea rows={2} maxLength={500} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
      </Field>
    </StepDrawer>
  );
}

/** Curing: one box per required day after the pour day (done ✓, missed in red, next, later) and the logs. */
export function CuringSection({ pour, onChange }: { pour: PourDetail; onChange: (d: PourDetail) => void }) {
  const [logging, setLogging] = React.useState(false);
  const c = pour.curing;
  const day = orgDateOf(pour.started_at);
  const done = new Set(c.logs.map((l) => l.date));
  const missed = new Set(c.missed);
  const days = Array.from({ length: c.required }, (_, i) => addDays(day, i + 1));
  const canLog = pour.can.curing;

  return (
    <Box title={`Curing · ${c.done} of ${c.required} days${c.complete ? ' · complete' : ''}`}
      right={canLog ? <Btn icon={Droplets} onClick={() => setLogging(true)} className="h-10 px-4">Log curing</Btn> : undefined}>
      {pour.status === 'pouring' && <p className="mb-2 text-xs text-fg-muted">Curing starts after the pour is finished.</p>}
      <ol className="mb-3 flex flex-wrap gap-1.5">
        {days.map((d, i) => {
          const state = done.has(d) ? 'done' : missed.has(d) ? 'missed' : d === c.next ? 'next' : 'later';
          return (
            <li key={d} title={`${shortDate(d)} · ${state === 'done' ? 'Done' : state === 'missed' ? 'Missed' : state === 'next' ? 'Next' : 'Later'}`}
              className={cx('flex h-14 w-12 flex-col items-center justify-center rounded-lg border text-[11px] font-semibold',
                state === 'done' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
                state === 'missed' && 'border-[var(--tt-danger)] bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
                state === 'next' && 'border-2 border-fg text-fg',
                state === 'later' && 'border-dashed border-line text-fg-muted')}>
              <span className="text-[10px] font-medium opacity-80">Day {i + 1}</span>
              {state === 'done' ? <Check className="h-4 w-4" /> : <span>{shortDate(d)}</span>}
            </li>
          );
        })}
      </ol>
      {c.missed.length > 0 && <p className="mb-2 text-xs font-semibold text-[var(--tt-danger)]">Missed: {c.missed.map(shortDate).join(', ')}</p>}
      {c.logs.length > 0 ? (
        <ul className="divide-y divide-line/60">
          {[...c.logs].reverse().map((l) => (
            <li key={l.id} className="flex flex-wrap items-start gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-fg"><span className="font-semibold">{shortDate(l.date)}</span> · {METHOD_LABEL[l.method] || l.method}</p>
                <p className="text-[11px] text-fg-muted">By {l.recorded_by.name}</p>
                {l.note && <p className="mt-0.5 whitespace-pre-wrap text-xs text-fg">{l.note}</p>}
              </div>
              {l.photos.length > 0 && <PhotoGrid photos={l.photos} size="xs" />}
            </li>
          ))}
        </ul>
      ) : <p className="text-xs text-fg-muted">No curing logged yet.</p>}
      {canLog && <LogDrawer open={logging} pour={pour} onClose={() => setLogging(false)} onDone={(d) => { setLogging(false); onChange(d); }} />}
    </Box>
  );
}
