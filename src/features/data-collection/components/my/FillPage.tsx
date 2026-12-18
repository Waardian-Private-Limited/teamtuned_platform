'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, History, Send } from 'lucide-react';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { ApiError, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import * as api from '../../api/dc.api';
import { useAsync } from '../../hooks/useAsync';
import type { Errors, PlaceItem, PlaceValue, PrefillResponse, Values } from '../../types/dc.types';
import { carriedPart, hasCarry, isEmpty, mergePrefill, newUuid, placeFieldOf, placeToken, undoCarried, validate } from '../../utils/schema';
import { nearestPlace } from '../../utils/place';
import { Btn, Card, Pill, Skeleton } from '../shared/Ui';
import { FormRenderer } from '../renderer/FormRenderer';
import { useDevicePosition } from '../renderer/SystemFields';


/** "16 Dec" from a work date (YYYY-MM-DD, or a full timestamp). */
const dayText = (d: string) => {
  const day = new Date(`${String(d).slice(0, 10)}T00:00:00`);
  return Number.isNaN(day.getTime()) ? String(d) : day.toLocaleDateString([], { day: 'numeric', month: 'short' });
};

/** Fills one run (kind "run") or one open form (kind "open"). Drafts save on the server after a pause so the form can be finished on another device. */
export function FillPage({ kind, id, basePath }: { kind: 'run' | 'open'; id: number; basePath: string }) {
  const router = useRouter();
  const where = useDevicePosition();
  const { data, loading, error } = useAsync(() => (kind === 'run' ? api.myRun(id) : api.myOpenForm(id)), [kind, id]);
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<string>('');
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const started = useRef(false);
  const touched = useRef(false);
  const uuid = useRef(newUuid());
  const key = kind === 'run' ? `run:${id}` : `open:${id}`;
  const versionId = data ? (kind === 'run' ? data.run!.form_version_id : data.form!.version_id) : 0;
  const flags = data ? (kind === 'run' ? data.run!.flags : data.form!.flags) : {};
  const title = data ? (kind === 'run' ? data.run!.title : data.form!.title) : '';
  const locked = Boolean(data && kind === 'run' && ['submitted', 'in_review', 'approved', 'rejected', 'cancelled'].includes(data.run!.display));
  const run = data?.run;
  // One shared report per site: the place is always the run's site.
  const placeLocked = Boolean(run?.shared && run.site_id);
  const pf = useMemo(() => (data ? placeFieldOf(data.schema.fields) : null), [data]);
  // "Keep from last time": the kept values are asked for whenever the place is set (also for a draft or a sent-back
  // submission, for the locked fields); the other carried values fill a fresh entry only.
  const canPrefill = Boolean(data && hasCarry(data.schema.fields) && !locked);
  const fresh = Boolean(data && !data.draft && !data.previous);
  const [ready, setReady] = useState(false);
  const valuesRef = useRef(values);
  valuesRef.current = values;

  useEffect(() => {
    if (!data || started.current) return;
    started.current = true;
    setValues(data.previous?.values || data.draft?.values || {});
    setReady(true);
  }, [data]);

  // The places the place field offers.
  const [places, setPlaces] = useState<PlaceItem[] | undefined>(undefined);
  const [placesError, setPlacesError] = useState('');
  useEffect(() => {
    if (!pf || !versionId || locked) return undefined;
    let live = true;
    api.myPlaces(versionId)
      .then((r) => { if (live) setPlaces(r.items); })
      .catch((e) => { if (live) setPlacesError(messageOf(e)); });
    return () => { live = false; };
  }, [pf, versionId, locked]);

  // Starting place, first that applies: the shared run's site (locked); a place already in the draft / sent-back
  // answers; the nearest place by GPS; the run's own site when it is offered; otherwise empty.
  const placeDone = useRef(false);
  useEffect(() => {
    if (!ready || !pf || !data || placeDone.current) return;
    if (locked) { placeDone.current = true; return; }
    const key = pf.key;
    const current = values[key] as PlaceValue | undefined;
    if (placeLocked && run?.site_id) {
      placeDone.current = true;
      if (!(current?.type === 'site' && Number(current.id) === run.site_id)) setValues((v) => ({ ...v, [key]: { type: 'site', id: run.site_id, name: run.site_name || undefined } }));
      return;
    }
    if (!isEmpty(current)) { placeDone.current = true; return; }
    if (places === undefined && !placesError) return;
    const list = places || [];
    if (pf.config?.auto && list.length) {
      if (!where.geo && !where.error) return;
      const near = where.geo ? nearestPlace(list, where.geo) : null;
      if (near) { placeDone.current = true; setValues((v) => ({ ...v, [key]: near })); return; }
    }
    placeDone.current = true;
    const own = run?.site_id ? list.find((p) => p.type === 'site' && p.id === run.site_id) : undefined;
    if (own) setValues((v) => ({ ...v, [key]: { type: own.type, id: own.id, name: own.name } }));
  }, [ready, pf, data, locked, placeLocked, run, values, places, placesError, where.geo, where.error]);

  // Keep from last time: when the place is set or changed (on load for forms without a place field), ask for the kept
  // values. Locked keys always take them, read-only; a fresh entry also takes every other carried answer (Undo puts
  // back what was there before, never touching locked fields). A place change re-applies the locks of the new place.
  const token = pf ? placeToken(values[pf.key]) : null;
  const asked = useRef<string | null | undefined>(undefined);
  const prefillSeq = useRef(0);
  const [filled, setFilled] = useState<{ from: NonNullable<PrefillResponse['from']>; before: Values } | null>(null);
  const filledRef = useRef(filled);
  filledRef.current = filled;
  const [locks, setLocks] = useState<string[]>([]);
  const locksRef = useRef(locks);
  locksRef.current = locks;
  // What a field held before a lock overwrote it, put back if the lock goes away (an entry opened from a draft).
  const preLock = useRef<Values>({});
  useEffect(() => {
    if (!ready || !canPrefill || !versionId || !data) return;
    const fields = data.schema.fields;
    // `release`: the place was cleared, so every lock goes and nothing else changes.
    const apply = (res: PrefillResponse, release = false) => {
      const nextLocks = (res.locked || []).filter((k) => fields.some((f) => f.key === k && f.type !== 'group'));
      const restore: Values = {};
      for (const k of locksRef.current) {
        if (nextLocks.includes(k) || !(k in preLock.current)) continue;
        restore[k] = preLock.current[k];
        delete preLock.current[k];
      }
      for (const k of nextLocks) if (!(k in preLock.current)) preLock.current[k] = valuesRef.current[k];
      // Nothing earlier here and nothing of ours on screen: leave what the person typed alone.
      const carried = !release && fresh && Boolean(res.from || filledRef.current);
      const before = filledRef.current ? filledRef.current.before : carriedPart(fields, valuesRef.current);
      setValues((cur) => mergePrefill(fields, cur, res.values, nextLocks, { carried, restore }));
      setLocks(nextLocks);
      if (!release) setFilled(carried && res.from ? { from: res.from, before } : null);
    };
    if (pf && !token) {
      if (asked.current === null) return;
      asked.current = null;
      prefillSeq.current += 1;
      if (locksRef.current.length) apply({ values: {}, locked: [], from: null }, true);
      return;
    }
    if (asked.current === token) return;
    asked.current = token;
    const mine = (prefillSeq.current += 1);
    api.myPrefill(versionId, token || undefined).then((res) => { if (mine === prefillSeq.current) apply(res); }).catch(() => undefined);
  }, [ready, canPrefill, fresh, versionId, data, pf, token]);

  const undoPrefill = () => {
    if (!data || !filled) return;
    const before = filled.before;
    touched.current = true;
    setValues((cur) => undoCarried(data.schema.fields, cur, before, locksRef.current));
    setFilled(null);
  };
  const placeType = pf ? (values[pf.key] as PlaceValue | undefined)?.type : undefined;
  const lockNote = !pf ? 'Set for you' : placeType === 'other' ? 'Set for this location' : 'Set for this site';
  const filledText = filled
    ? filled.from.source === 'admin'
      ? `Set by ${filled.from.updated_by || 'an admin'} on ${dayText(filled.from.work_date || filled.from.updated_at || '')}.`
      : `Filled from the entry of ${dayText(filled.from.work_date)}.`
    : '';

  // Draft autosave: one request after the person pauses typing.
  useEffect(() => {
    if (!touched.current || !versionId) return undefined;
    const t = setTimeout(() => { api.putDraft(key, versionId, values).then(() => setSaved(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))).catch(() => undefined); }, 1500);
    return () => clearTimeout(t);
  }, [values, key, versionId]);

  const upload = useCallback((f: File | Blob) => api.uploadAttachment(f), []);

  const submit = async () => {
    if (!data) return;
    const local = validate(data.schema.fields, values);
    setErrors(local);
    if (Object.keys(local).length) { showError('Fix the highlighted fields'); return; }
    setBusy(true);
    try {
      if (flags.require_location && !where.geo) { showError(where.error || 'Waiting for your location'); where.retry(); return; }
      await api.submitForm({ ...(kind === 'run' ? { run_id: id } : { assignment_id: id }), client_uuid: uuid.current, values, geo: where.geo, captured_at: new Date().toISOString() });
      showSuccess('Sent');
      router.push(`${basePath}/my`);
    } catch (e) {
      const server = (e instanceof ApiError ? (e.data as { details?: { errors?: Errors } })?.details?.errors : undefined);
      if (server) { setErrors(server); showError('Fix the highlighted fields'); } else showError(messageOf(e));
    } finally { setBusy(false); }
  };

  const back = () => (touched.current ? setConfirm({ title: 'Leave this form?', cta: 'Leave', body: 'What you typed is saved as a draft. You can finish it later.', run: () => router.push(`${basePath}/my`) }) : router.push(`${basePath}/my`));

  if (loading && !data) return <div className="mx-auto max-w-2xl space-y-3 p-4"><Skeleton className="h-10" /><Skeleton className="h-96" /></div>;
  if (error || !data) return <div className="mx-auto max-w-2xl p-6 text-sm text-[var(--tt-danger)]">{error || 'This form is not available'}</div>;

  return (
    <div className="mx-auto max-w-2xl p-4 sm:p-6">
      <div className="mb-4 flex items-center gap-2">
        <button type="button" aria-label="Back" onClick={back} className="rounded-lg p-2 text-fg-muted hover:bg-bg-subtle"><ArrowLeft className="h-4 w-4" /></button>
        <div className="min-w-0 flex-1"><h1 className="truncate text-base font-bold text-fg sm:text-lg">{title}</h1><p className="truncate text-xs text-fg-muted">{kind === 'run' ? `${data.run!.site_name || ''} · due ${new Date(data.run!.due_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : 'Fill any time'}{saved ? ` · draft saved ${saved}` : ''}</p></div>
        {data.run?.display === 'overdue' && <Pill label="Overdue" tone="bad" />}
      </div>
      {data.previous?.review_note && <p className="mb-3 rounded-lg border border-[var(--tt-danger)]/30 bg-[var(--tt-danger-soft)] px-3 py-2 text-xs text-fg"><span className="font-semibold">Sent back: </span>{data.previous.review_note}</p>}
      <Card>
        {filled && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-bg-subtle px-3 py-2">
            <span className="inline-flex items-center gap-1.5 text-xs text-fg"><History className="h-3.5 w-3.5 text-fg-muted" />{filledText} {locks.length ? 'You can change anything not locked.' : 'You can change anything.'}</span>
            <button type="button" onClick={undoPrefill} className="text-xs font-semibold text-fg underline">Undo</button>
          </div>
        )}
        <FormRenderer schema={data.schema} values={values} onChange={(v) => { touched.current = true; setValues(v); }} errors={errors}
          env={{ upload, readOnly: locked, places, placesLoading: Boolean(pf) && places === undefined && !placesError, placesError, placeLocked, locked: locks, lockNote }} />
        {where.error && !where.geo && <p className="mt-2 text-xs text-[var(--tt-danger)]">{where.error} · <button type="button" onClick={where.retry} className="font-semibold underline">Retry</button></p>}
      </Card>
      <div className="sticky bottom-0 -mx-4 mt-4 flex justify-end gap-2 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-b-xl">
        <Btn onClick={back}>Cancel</Btn>
        <Btn variant="primary" busy={busy} disabled={locked} icon={<Send className="h-4 w-4" />} onClick={submit}>{data.previous ? 'Send again' : 'Submit'}</Btn>
      </div>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
