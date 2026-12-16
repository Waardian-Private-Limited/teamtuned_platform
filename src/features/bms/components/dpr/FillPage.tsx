'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Copy, Plus, Save, Send, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { formatDate, orgToday, useOrgTimezone } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { Switch } from '@/components/ui/Switch';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, btnClass } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/dpr.api';
import type { DprForm, DprHindrance, DprMachine, DprReport, DprSaveBody, DprSection, DprSky, DprVisitor, DprVisitorWho } from '../../api/dpr.api';
import { SECTION_LABEL, SKY_OPTIONS, VISITOR_OPTIONS } from '../../constants/dpr.constants';
import { SitePicker, useUrlState } from '../commercial/parts';
import { Box } from '../pours/parts';
import { newUuid, uploadFile } from '../safety/parts';
import { dropErrors, otherErrors, PickOne } from '../ui';
import { checkLines, emptyLine, LineRow, toDraftLine, toLine, type LineDraft } from './lines';
import { AutoBlock, DprStatusPill, Select, TargetsTable, useDprSites, useFirstSite } from './parts';

interface MachineDraft { key: string; name: string | null; count: string; hours: string; idle: boolean }
interface HindranceDraft { key: string; reason: string | null; party_id: number | null; hours: string; location_id: string | null; note: string }
interface VisitorDraft { key: string; who: DprVisitorWho | null; name: string; note: string }

interface Draft {
  work_done: LineDraft[];
  planned: LineDraft[];
  machinery: MachineDraft[];
  sky: DprSky | null;
  rain_hours: string;
  hindrances: HindranceDraft[];
  visitors: VisitorDraft[];
  remarks: string;
  photos: QsPhoto[];
}

let seq = 0;
const k = () => `r${(seq += 1)}`;
const numStr = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
const toMachine = (m: DprMachine): MachineDraft => ({ key: k(), name: m.name || null, count: String(m.count ?? 1), hours: numStr(m.hours), idle: Boolean(m.idle) });

function toDraft(r: DprReport | null): Draft {
  const d = r?.data || {};
  return {
    work_done: (d.work_done || []).map(toDraftLine),
    planned: (d.planned || []).map(toDraftLine),
    machinery: (d.machinery || []).map(toMachine),
    sky: d.weather?.sky || null,
    rain_hours: d.weather?.sky === 'rain' ? numStr(d.weather.rain_hours) : '',
    hindrances: (d.hindrances || []).map((h) => ({ key: k(), reason: h.reason || null, party_id: h.party_id, hours: numStr(h.hours), location_id: h.location_id, note: h.note || '' })),
    visitors: (d.visitors || []).map((v) => ({ key: k(), who: v.who || null, name: v.name || '', note: v.note || '' })),
    remarks: d.remarks || '',
    photos: r?.photos || [],
  };
}

const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));
const badNum = (v: string, max: number) => v.trim() !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0 || Number(v) > max);

function body(f: DprForm, d: Draft, uuid: string | undefined): DprSaveBody {
  const on = (s: DprSection) => f.settings.sections[s].on;
  return {
    site_id: f.site.id,
    date: f.date,
    ...(uuid && !f.report ? { client_uuid: uuid } : {}),
    ...(on('work_done') ? { work_done: d.work_done.map(toLine) } : {}),
    ...(on('planned') ? { planned: d.planned.map(toLine) } : {}),
    ...(on('machinery') ? { machinery: d.machinery.map((m): DprMachine => ({ name: m.name || '', count: m.count.trim() === '' ? 1 : Number(m.count), hours: numOrNull(m.hours), idle: m.idle })) } : {}),
    ...(on('weather') ? { weather: d.sky ? { sky: d.sky, rain_hours: d.sky === 'rain' ? numOrNull(d.rain_hours) : 0 } : null } : {}),
    ...(on('hindrances') ? { hindrances: d.hindrances.map((h): DprHindrance => ({ reason: h.reason || '', party_id: h.party_id, hours: numOrNull(h.hours), location_id: h.location_id, note: h.note.trim() || null })) } : {}),
    ...(on('visitors') ? { visitors: d.visitors.map((v): DprVisitor => ({ who: (v.who || '') as DprVisitorWho, name: v.name.trim() || null, note: v.note.trim() || null })) } : {}),
    ...(on('remarks') ? { remarks: d.remarks.trim() || null } : {}),
    photos: toPhotos(d.photos),
  };
}

function check(f: DprForm, d: Draft): Record<string, string> {
  const on = (s: DprSection) => f.settings.sections[s].on;
  let e: Record<string, string> = {};
  if (on('work_done')) e = { ...e, ...checkLines('work_done', d.work_done, { needQty: true }) };
  if (on('planned')) e = { ...e, ...checkLines('planned', d.planned, { needQty: false }) };
  if (on('machinery')) d.machinery.forEach((m, i) => {
    if (!m.name) e[`machinery.${i}.name`] = 'Pick the machine';
    if (m.count.trim() !== '' && (!/^\d+$/.test(m.count.trim()) || Number(m.count) < 1 || Number(m.count) > 999)) e[`machinery.${i}.count`] = 'How many';
    if (badNum(m.hours, 24 * 999)) e[`machinery.${i}.hours`] = 'Hours';
  });
  if (on('weather') && d.sky === 'rain' && badNum(d.rain_hours, 24)) e['weather.rain_hours'] = 'Hours: 0 to 24';
  if (on('hindrances')) d.hindrances.forEach((h, i) => {
    if (!h.reason) e[`hindrances.${i}.reason`] = 'Pick the reason';
    if (badNum(h.hours, 24)) e[`hindrances.${i}.hours`] = 'Hours: 0 to 24';
    if (h.reason === 'Other' && !h.note.trim()) e[`hindrances.${i}.note`] = 'Say what';
  });
  if (on('visitors')) d.visitors.forEach((v, i) => { if (!v.who) e[`visitors.${i}.who`] = 'Pick who came'; });
  return e;
}

/** A section card: title (with * when required), the section's own error under the title, then the body. */
function FormCard({ title, required, error, right, children }: { title: string; required?: boolean; error?: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={cx('space-y-3 rounded-xl border bg-surface p-3 sm:p-4', error ? 'border-[var(--tt-danger)]' : 'border-line')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-fg">{title}{required && <span className="text-[var(--tt-danger)]"> *</span>}</h2>
          {error && <p role="alert" className="mt-0.5 text-xs font-medium text-[var(--tt-danger)]">{error}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  );
}

const iconBtn = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg';
const withCurrent = (list: string[], v: string | null) => (v && !list.includes(v) ? [v, ...list] : list);

/** The form of one site and day, driven by GET /dpr/form. */
function Form({ f, onReport }: { f: DprForm; onReport: (r: DprReport) => void }) {
  const router = useRouter();
  const base = useQsBase();
  const [d, setD] = React.useState<Draft>(() => toDraft(f.report));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState<'save' | 'send' | null>(null);
  const uuid = React.useRef(newUuid());
  const s = f.settings;
  const on = (x: DprSection) => s.sections[x].on;
  const req = (x: DprSection) => s.sections[x].on && s.sections[x].required;
  const locked = Boolean(f.blocked && !f.report) || Boolean(f.report && !f.report.can.edit);
  const places = f.picks.places;

  const patch = (p: Partial<Draft>, ...keys: string[]) => { setD((x) => ({ ...x, ...p })); if (keys.length) setErrors((e) => dropErrors(e, ...keys)); };
  const setLine = (sec: 'work_done' | 'planned', i: number, p: Partial<LineDraft>) => {
    setD((x) => ({ ...x, [sec]: x[sec].map((l, j) => (j === i ? { ...l, ...p } : l)) }));
    setErrors((e) => dropErrors(e, `${sec}.${i}`));
  };
  const addLine = (sec: 'work_done' | 'planned') => patch({ [sec]: [...d[sec], emptyLine(f.picks, s.activities)] } as Partial<Draft>, sec);
  const removeAt = <K extends 'work_done' | 'planned' | 'machinery' | 'hindrances' | 'visitors'>(sec: K, i: number) => {
    setD((x) => ({ ...x, [sec]: (x[sec] as unknown[]).filter((_, j) => j !== i) }));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([key]) => !key.startsWith(`${sec}.`))));
  };
  const setRow = <K extends 'machinery' | 'hindrances' | 'visitors'>(sec: K, i: number, p: Partial<Draft[K][number]>, field: string) => {
    setD((x) => ({ ...x, [sec]: (x[sec] as Draft[K][number][]).map((r, j) => (j === i ? { ...r, ...p } : r)) }));
    setErrors((e) => dropErrors(e, `${sec}.${i}.${field}`));
  };
  const y = f.yesterday;

  async function persist(): Promise<DprReport | null> {
    const local = check(f, d);
    setErrors(local);
    setGeneral('');
    if (Object.keys(local).length) return null;
    try {
      const out = await api.save(body(f, d, uuid.current));
      onReport(out);
      return out;
    } catch (e) { const x = fieldErrorsOf(e); setErrors(x.fields); setGeneral(x.general); return null; }
  }
  async function saveDraft() {
    setBusy('save');
    try { if (await persist()) showSuccess('Draft saved'); } finally { setBusy(null); }
  }
  async function send() {
    setBusy('send');
    try {
      const saved = await persist();
      if (!saved) return;
      try {
        const out = await api.submit(saved.id);
        showSuccess('Sent for approval');
        router.push(`${base}/dpr/${out.id}`);
      } catch (e) { const x = fieldErrorsOf(e); setErrors(x.fields); setGeneral(x.general); }
    } finally { setBusy(null); }
  }

  const err = (key: string) => errors[key];
  const shownKey = (key: string) => /^(work_done|planned|machinery|hindrances|visitors)(\.\d+\.\w+)?$/.test(key) || ['weather', 'weather.sky', 'weather.rain_hours', 'remarks', 'photos'].includes(key);
  const rest = general || otherErrors(errors, shownKey);
  const units = s.units;
  const lineRows = (sec: 'work_done' | 'planned') => (
    <ul className="space-y-2">
      {d[sec].map((l, i) => (
        <LineRow key={l.key} n={i + 1} line={l} picks={f.picks} activities={s.activities} units={units} disabled={locked} errors={errors} at={(fld) => `${sec}.${i}.${fld}`}
          onChange={(p) => setLine(sec, i, p)} onRemove={() => removeAt(sec, i)} />
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-3">
      {f.report && f.report.status === 'draft' && f.report.sent_back_count > 0 && <p className="rounded-xl border border-line bg-surface p-3 text-sm font-medium text-fg">Sent back. Fix it and send it again.</p>}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {!places.length && <p className="rounded-xl border border-line bg-surface p-3 text-sm text-fg">This site has no towers or areas yet. Add them in BMS settings › Site setup to add work lines.</p>}

          {on('work_done') && (
            <FormCard title={SECTION_LABEL.work_done} required={req('work_done')} error={err('work_done')}
              right={!locked && <Btn size="sm" variant="secondary" icon={Plus} disabled={!places.length} onClick={() => addLine('work_done')}>Add work</Btn>}>
              {d.work_done.length ? lineRows('work_done') : <p className="text-xs text-fg-muted">No work added.</p>}
            </FormCard>
          )}

          {on('planned') && (
            <FormCard title={SECTION_LABEL.planned} required={req('planned')} error={err('planned')}
              right={!locked && (
                <div className="flex flex-wrap gap-2">
                  {y && y.planned.length > 0 && (
                    <Btn size="sm" variant="secondary" icon={Copy} onClick={() => patch({ planned: [...d.planned, ...y.planned.map(toDraftLine)] }, 'planned')}>Same as yesterday</Btn>
                  )}
                  <Btn size="sm" variant="secondary" icon={Plus} disabled={!places.length} onClick={() => addLine('planned')}>Add work</Btn>
                </div>
              )}>
              {y && y.planned.length > 0 && !locked && <p className="text-[11px] text-fg-muted">Yesterday: the report of {formatDate(y.date)}.</p>}
              {d.planned.length ? lineRows('planned') : <p className="text-xs text-fg-muted">No work added.</p>}
            </FormCard>
          )}

          {on('machinery') && (
            <FormCard title={SECTION_LABEL.machinery} required={req('machinery')} error={err('machinery')}
              right={!locked && (
                <div className="flex flex-wrap gap-2">
                  {y && y.machinery.length > 0 && (
                    <Btn size="sm" variant="secondary" icon={Copy} onClick={() => patch({ machinery: [...d.machinery, ...y.machinery.map(toMachine)] }, 'machinery')}>Same as yesterday</Btn>
                  )}
                  <Btn size="sm" variant="secondary" icon={Plus} onClick={() => patch({ machinery: [...d.machinery, { key: k(), name: null, count: '1', hours: '', idle: false }] }, 'machinery')}>Add machine</Btn>
                </div>
              )}>
              {d.machinery.length ? (
                <ul className="space-y-2">
                  {d.machinery.map((m, i) => {
                    const e = (fld: string) => err(`machinery.${i}.${fld}`);
                    return (
                      <li key={m.key} className="grid items-start gap-3 rounded-lg border border-line p-3 sm:grid-cols-[minmax(0,1fr)_6rem_7rem_auto_auto]">
                        <Field label="Machine" error={e('name')}>
                          <Select<string> label={`Machine ${i + 1}`} value={m.name} disabled={locked} error={e('name')} placeholder="Pick the machine"
                            options={withCurrent(s.machinery, m.name).map((x) => ({ value: x, label: x }))} onChange={(v) => setRow('machinery', i, { name: v }, 'name')} />
                        </Field>
                        <Field label="Count" error={e('count')}>
                          <input type="number" min={1} max={999} step={1} value={m.count} disabled={locked} aria-label={`Machine ${i + 1} count`} aria-invalid={Boolean(e('count'))}
                            onChange={(x) => setRow('machinery', i, { count: x.target.value }, 'count')} className={inputCls(e('count'))} />
                        </Field>
                        <Field label="Hours" error={e('hours')}>
                          <input type="number" inputMode="decimal" min={0} step="any" value={m.hours} disabled={locked} aria-label={`Machine ${i + 1} hours`} aria-invalid={Boolean(e('hours'))}
                            onChange={(x) => setRow('machinery', i, { hours: x.target.value }, 'hours')} className={inputCls(e('hours'))} />
                        </Field>
                        <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-fg sm:mt-6 sm:text-[13px]">
                          <Switch checked={m.idle} disabled={locked} onChange={(idle) => setRow('machinery', i, { idle }, 'idle')} label={`Machine ${i + 1} idle`} />Idle
                        </label>
                        {!locked && <button type="button" aria-label={`Remove machine ${i + 1}`} onClick={() => removeAt('machinery', i)} className={cx(iconBtn, 'sm:mt-6')}><Trash2 className="h-4 w-4" /></button>}
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-xs text-fg-muted">No machines added.</p>}
            </FormCard>
          )}

          {on('weather') && (
            <FormCard title={SECTION_LABEL.weather} required={req('weather')} error={err('weather')}>
              <div className="flex flex-wrap items-start gap-4">
                <Field label="Sky" error={err('weather.sky')}>
                  <PickOne<DprSky> label="Weather" value={d.sky} disabled={locked} error={err('weather.sky')} options={SKY_OPTIONS}
                    onChange={(v) => patch({ sky: v, rain_hours: v === 'rain' ? d.rain_hours : '' }, 'weather', 'weather.sky', 'weather.rain_hours')} />
                </Field>
                {d.sky === 'rain' && (
                  <Field label="Rain hours" error={err('weather.rain_hours')} className="w-36">
                    <input type="number" inputMode="decimal" min={0} max={24} step={0.5} value={d.rain_hours} disabled={locked} aria-label="Rain hours" aria-invalid={Boolean(err('weather.rain_hours'))}
                      onChange={(x) => patch({ rain_hours: x.target.value }, 'weather.rain_hours')} className={inputCls(err('weather.rain_hours'))} />
                  </Field>
                )}
              </div>
            </FormCard>
          )}

          {on('hindrances') && (
            <FormCard title={SECTION_LABEL.hindrances} required={req('hindrances')} error={err('hindrances')}
              right={!locked && <Btn size="sm" variant="secondary" icon={Plus} onClick={() => patch({ hindrances: [...d.hindrances, { key: k(), reason: null, party_id: null, hours: '', location_id: null, note: '' }] }, 'hindrances')}>Add hindrance</Btn>}>
              {d.hindrances.length ? (
                <ul className="space-y-2">
                  {d.hindrances.map((h, i) => {
                    const e = (fld: string) => err(`hindrances.${i}.${fld}`);
                    return (
                      <li key={h.key} className="space-y-3 rounded-lg border border-line p-3">
                        <div className="flex items-start gap-2">
                          <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_7rem]">
                            <Field label="Reason" error={e('reason')}>
                              <Select<string> label={`Hindrance ${i + 1} reason`} value={h.reason} disabled={locked} error={e('reason')} placeholder="Pick the reason"
                                options={withCurrent(s.hindrance_reasons, h.reason).map((x) => ({ value: x, label: x }))} onChange={(v) => setRow('hindrances', i, { reason: v }, 'reason')} />
                            </Field>
                            <Field label="Who" error={e('party_id')}>
                              <Select<number> label={`Hindrance ${i + 1} who`} value={h.party_id} disabled={locked} error={e('party_id')} allowEmpty placeholder="No one named"
                                options={f.picks.parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => setRow('hindrances', i, { party_id: v }, 'party_id')} />
                            </Field>
                            <Field label="Hours" error={e('hours')}>
                              <input type="number" inputMode="decimal" min={0} max={24} step={0.5} value={h.hours} disabled={locked} aria-label={`Hindrance ${i + 1} hours`} aria-invalid={Boolean(e('hours'))}
                                onChange={(x) => setRow('hindrances', i, { hours: x.target.value }, 'hours')} className={inputCls(e('hours'))} />
                            </Field>
                          </div>
                          {!locked && <button type="button" aria-label={`Remove hindrance ${i + 1}`} onClick={() => removeAt('hindrances', i)} className={cx(iconBtn, 'mt-6')}><Trash2 className="h-4 w-4" /></button>}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
                          <Field label="Where" error={e('location_id')}>
                            <Select<string> label={`Hindrance ${i + 1} where`} value={h.location_id} disabled={locked} error={e('location_id')} allowEmpty placeholder="Whole site"
                              options={places.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => setRow('hindrances', i, { location_id: v }, 'location_id')} />
                          </Field>
                          <Field label="Note" required={h.reason === 'Other'} error={e('note')}>
                            <input value={h.note} maxLength={300} disabled={locked} placeholder={h.reason === 'Other' ? 'Say what held the work' : 'Optional'} aria-label={`Hindrance ${i + 1} note`} aria-invalid={Boolean(e('note'))}
                              onChange={(x) => setRow('hindrances', i, { note: x.target.value }, 'note')} className={inputCls(e('note'))} />
                          </Field>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-xs text-fg-muted">Nothing held the work.</p>}
            </FormCard>
          )}

          {on('visitors') && (
            <FormCard title={SECTION_LABEL.visitors} required={req('visitors')} error={err('visitors')}
              right={!locked && <Btn size="sm" variant="secondary" icon={Plus} onClick={() => patch({ visitors: [...d.visitors, { key: k(), who: null, name: '', note: '' }] }, 'visitors')}>Add visitor</Btn>}>
              {d.visitors.length ? (
                <ul className="space-y-2">
                  {d.visitors.map((v, i) => {
                    const e = (fld: string) => err(`visitors.${i}.${fld}`);
                    return (
                      <li key={v.key} className="space-y-3 rounded-lg border border-line p-3">
                        <div className="flex items-start gap-2">
                          <Field label="Who came" error={e('who')} className="flex-1">
                            <PickOne<DprVisitorWho> label={`Visitor ${i + 1} who`} value={v.who} disabled={locked} error={e('who')} options={VISITOR_OPTIONS} onChange={(x) => setRow('visitors', i, { who: x }, 'who')} />
                          </Field>
                          {!locked && <button type="button" aria-label={`Remove visitor ${i + 1}`} onClick={() => removeAt('visitors', i)} className={iconBtn}><Trash2 className="h-4 w-4" /></button>}
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2">
                          <Field label="Name" error={e('name')}>
                            <input value={v.name} maxLength={120} disabled={locked} placeholder="Optional" aria-label={`Visitor ${i + 1} name`} onChange={(x) => setRow('visitors', i, { name: x.target.value }, 'name')} className={inputCls(e('name'))} />
                          </Field>
                          <Field label="Note" error={e('note')}>
                            <input value={v.note} maxLength={300} disabled={locked} placeholder="Optional" aria-label={`Visitor ${i + 1} note`} onChange={(x) => setRow('visitors', i, { note: x.target.value }, 'note')} className={inputCls(e('note'))} />
                          </Field>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="text-xs text-fg-muted">No visitors.</p>}
            </FormCard>
          )}

          {on('remarks') && (
            <FormCard title={SECTION_LABEL.remarks} required={req('remarks')} error={err('remarks')}>
              <textarea rows={3} maxLength={2000} value={d.remarks} disabled={locked} aria-label="Remarks" aria-invalid={Boolean(err('remarks'))}
                onChange={(x) => patch({ remarks: x.target.value }, 'remarks')} className={areaCls(err('remarks'))} />
            </FormCard>
          )}

          <FormCard title={s.min_photos ? `Photos · at least ${s.min_photos}` : 'Photos'} required={s.min_photos > 0} error={err('photos')}>
            <PhotoPicker value={d.photos} max={30} upload={uploadFile} error={err('photos') ? ' ' : undefined} ariaLabel="Add site photo" onChange={(p) => patch({ photos: p }, 'photos')} />
          </FormCard>
        </div>

        <div className="min-w-0 space-y-3">
          <Box title="From the day's records"><AutoBlock auto={f.auto} /></Box>
          {f.targets.length > 0 && <Box title="Month targets"><TargetsTable targets={f.targets} showToday={false} /></Box>}
        </div>
      </div>

      {!locked && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-line bg-surface p-3 shadow-xs">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" icon={Save} loading={busy === 'save'} disabled={busy !== null} onClick={() => void saveDraft()} className="h-10">Save draft</Btn>
          <Btn icon={Send} loading={busy === 'send'} disabled={busy !== null} onClick={() => void send()} className="h-10 px-4">Send</Btn>
        </div>
      )}
    </div>
  );
}

/** Fill the daily report of a site and day (`?site=&date=`). Shows plainly why a day cannot be filled. */
export function FillPage() {
  const base = useQsBase();
  const tz = useOrgTimezone();
  const today = orgToday(tz);
  const [url, setUrl] = useUrlState(['site', 'date']);
  const siteId = Number(url.site) || null;
  const date = url.date && /^\d{4}-\d{2}-\d{2}$/.test(url.date) ? url.date : today;
  const { sites, loading: sitesLoading } = useDprSites();
  const activeSites = React.useMemo(() => sites.filter((x) => x.active), [sites]);
  useFirstSite(activeSites, siteId, (id) => setUrl({ site: id }));
  const f = useAsync(() => (siteId ? api.form(siteId, date) : Promise.resolve(null)), [siteId, date]);
  const form = f.data && f.data.site.id === siteId && f.data.date === date ? f.data : null;
  const r = form?.report || null;
  const back = `${base}/dpr${siteId ? `?site=${siteId}&month=${date.slice(0, 7)}` : ''}`;
  const sent = r && r.status !== 'draft';

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex min-w-0 items-start gap-2">
          <Link href={back} aria-label="Back to the calendar" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">Daily report</h1>
              {r && <DprStatusPill status={r.status} />}
              {r && <span className="text-xs font-semibold text-fg-muted">{r.number}</span>}
            </div>
            <p className="text-sm font-semibold text-fg">{form ? `${form.site.name} · ${formatDate(form.date, 'long')}` : formatDate(date, 'long')}</p>
          </div>
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="min-w-0 flex-1"><SitePicker sites={activeSites} value={siteId} loading={sitesLoading} onChange={(id) => setUrl({ site: id })} /></div>
          <Field label="Day" className="w-48">
            <input type="date" value={date} max={today} aria-label="Day" onChange={(e) => e.target.value && setUrl({ date: e.target.value === today ? null : e.target.value })} className={inputCls()} />
          </Field>
        </div>
        {form?.blocked && !r && <p className="border-t border-line pt-3 text-sm font-semibold text-fg">{form.blocked}. Nothing can be saved for this day.</p>}
      </header>

      {!sitesLoading && !activeSites.length ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No sites on the daily report" description="The BMS setup person puts a site on it in BMS settings › Daily report." />
        </div>
      ) : f.error ? (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Cannot fill this report" description={f.error} />
        </div>
      ) : !form ? (
        <div className="space-y-3"><div className="h-40 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-64 animate-pulse rounded-xl bg-bg-subtle" /></div>
      ) : sent ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-4">
          <p className="text-sm text-fg">{r!.status === 'archived' ? 'This day is an old report copied from the old DPR (read only).' : 'This report is already sent. Add a correction on the report instead.'}</p>
          <Link href={`${base}/dpr/${r!.id}`} className={cx(btnClass('primary'), 'ml-auto h-10 px-4')}>Open report</Link>
        </div>
      ) : (
        <Form key={`${form.site.id}-${form.date}`} f={form} onReport={(out) => f.setData({ ...form, report: out })} />
      )}
    </div>
  );
}
