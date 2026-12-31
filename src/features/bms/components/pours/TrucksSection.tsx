'use client';

import React from 'react';
import { LogOut, Plus, Undo2, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { formatTime } from '@/lib/datetime';
import { showError, showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls, PhotoGrid, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/concrete.api';
import { upload } from '../../api/inspections.api';
import type { ConcreteSettings, PourDetail, Truck, TruckStatus, TruckWarning } from '../../api/concrete.api';
import { m3, SHORTFALL_SHARE, warningText } from '../../constants/concrete.constants';
import { fromLocalInput, otherErrors, PickOne, toLocalInput } from '../ui';
import { Box, ReasonDialog, StepDrawer, useRun, type ReasonKind } from './parts';

const minutesBetween = (a: string | null, b: string | null) => (a && b ? Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000) : null);
const uploadFile = (f: File) => upload(f);

function Warnings({ list }: { list: TruckWarning[] }) {
  if (!list.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {list.map((w) => (
        <span key={w.code} className="whitespace-nowrap rounded border border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] px-1.5 py-px text-[10px] font-semibold text-[var(--tt-danger)]">{warningText(w)}</span>
      ))}
    </span>
  );
}

/** Log a truck: m³ first and big, then challan, vehicle, times, slump, temperature, challan photo, accepted or sent back. */
function AddTruckDrawer({ open, pour, settings, onClose, onDone }: { open: boolean; pour: PourDetail; settings: ConcreteSettings | null; onClose: () => void; onDone: (d: PourDetail) => void }) {
  const s = useRun(onDone, 'Truck added');
  const [qty, setQty] = React.useState('');
  const [challan, setChallan] = React.useState('');
  const [vehicle, setVehicle] = React.useState('');
  const [batch, setBatch] = React.useState('');
  const [arrival, setArrival] = React.useState('');
  const [exit, setExit] = React.useState('');
  const [slump, setSlump] = React.useState('');
  const [temp, setTemp] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [status, setStatus] = React.useState<TruckStatus>('accepted');
  const [reason, setReason] = React.useState('');
  const { reset } = s;
  React.useEffect(() => {
    if (!open) return;
    setQty(''); setChallan(''); setVehicle(''); setBatch(''); setArrival(toLocalInput(new Date())); setExit(''); setSlump(''); setTemp(''); setPhotos([]);
    setStatus('accepted'); setReason(''); reset();
  }, [open, reset]);

  const e = s.errors;
  const late = minutesBetween(fromLocalInput(batch), fromLocalInput(arrival));
  const lateWarn = settings && late !== null && late > settings.max_batch_minutes ? `Late ${late} min (limit ${settings.max_batch_minutes})` : '';
  const sl = slump.trim() === '' ? null : Number(slump);
  const slumpWarn = settings && sl !== null && (sl < settings.slump.min || sl > settings.slump.max) ? `Slump ${sl} (${settings.slump.min}–${settings.slump.max})` : '';

  const submit = () => {
    const local: Record<string, string> = {};
    const v = Number(qty);
    if (qty.trim() === '' || !(v > 0) || v > 20) local.m3 = 'm³ in this truck, up to 20';
    if (late !== null && late < 0) local.arrival_time = 'Arrival cannot be before batching';
    if ((minutesBetween(fromLocalInput(arrival), fromLocalInput(exit)) ?? 0) < 0) local.exit_time = 'Exit cannot be before arrival';
    if (status === 'rejected' && !reason.trim()) local.reject_reason = 'Say why it is sent back';
    void s.run(local, () => api.addTruck(pour.id, {
      m3: v, challan_no: challan.trim() || null, vehicle_no: vehicle.trim() || null, batch_time: fromLocalInput(batch), arrival_time: fromLocalInput(arrival), exit_time: fromLocalInput(exit),
      slump_mm: sl, temp_c: temp.trim() === '' ? null : Number(temp), status, reject_reason: status === 'rejected' ? reason.trim() : null, photos: toPhotos(photos),
    }));
  };
  const fields = ['m3', 'challan_no', 'vehicle_no', 'batch_time', 'arrival_time', 'exit_time', 'slump_mm', 'temp_c', 'status', 'reject_reason', 'photos'];

  return (
    <StepDrawer open={open} title="Add truck" onClose={onClose} busy={s.busy} cta="Add truck" onSubmit={submit} general={s.general || otherErrors(e, (k) => fields.includes(k) || k.startsWith('photos.'))}>
      <Field label="m³ in this truck" required error={e.m3}>
        <input autoFocus type="number" inputMode="decimal" min={0} max={20} step="any" value={qty} onChange={(x) => setQty(x.target.value)} aria-label="m³ in this truck" placeholder="6"
          className={cx(inputCls(e.m3), 'h-14 text-2xl font-bold sm:max-w-[10rem]')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Challan no." error={e.challan_no}>
          <input value={challan} maxLength={60} onChange={(x) => setChallan(x.target.value)} aria-label="Challan number" className={inputCls(e.challan_no)} />
        </Field>
        <Field label="Vehicle no." error={e.vehicle_no}>
          <input value={vehicle} maxLength={30} onChange={(x) => setVehicle(x.target.value.toUpperCase())} aria-label="Vehicle number" placeholder="MH12AB1234" className={inputCls(e.vehicle_no)} />
        </Field>
        <Field label="Batching time (on challan)" error={e.batch_time}>
          <input type="datetime-local" value={batch} onChange={(x) => setBatch(x.target.value)} aria-label="Batching time" className={inputCls(e.batch_time)} />
        </Field>
        <Field label="Arrived at site" error={e.arrival_time || undefined} hint={lateWarn ? <span className="font-semibold text-[var(--tt-danger)]">{lateWarn}</span> : late !== null && late >= 0 ? `${late} min after batching` : undefined}>
          <input type="datetime-local" value={arrival} onChange={(x) => setArrival(x.target.value)} aria-label="Arrived at site" className={inputCls(e.arrival_time)} />
        </Field>
        <Field label="Left site" error={e.exit_time} hint="Can be added later, when it leaves">
          <input type="datetime-local" value={exit} onChange={(x) => setExit(x.target.value)} aria-label="Left site" className={inputCls(e.exit_time)} />
        </Field>
        <Field label="Slump (mm)" error={e.slump_mm} hint={slumpWarn ? <span className="font-semibold text-[var(--tt-danger)]">{slumpWarn}</span> : settings ? `${settings.slump.min}–${settings.slump.max} mm` : undefined}>
          <input type="number" inputMode="numeric" min={0} value={slump} onChange={(x) => setSlump(x.target.value)} aria-label="Slump in mm" className={inputCls(e.slump_mm)} />
        </Field>
        <Field label="Concrete temperature (°C)" error={e.temp_c}>
          <input type="number" inputMode="decimal" step="any" value={temp} onChange={(x) => setTemp(x.target.value)} aria-label="Concrete temperature" className={inputCls(e.temp_c)} />
        </Field>
      </div>
      <Field label="Photo of challan" error={e.photos}>
        <PhotoPicker value={photos} max={3} upload={uploadFile} error={e.photos} ariaLabel="Add photo of challan" onChange={setPhotos} />
      </Field>
      <Field label="Truck" error={e.status}>
        <PickOne<TruckStatus> label="Truck accepted or sent back" value={status} error={e.status}
          options={[{ value: 'accepted', label: 'Accepted' }, { value: 'rejected', label: 'Sent back' }]} onChange={setStatus} />
      </Field>
      {status === 'rejected' && (
        <Field label="Why it is sent back" required error={e.reject_reason}>
          <textarea rows={2} maxLength={500} value={reason} onChange={(x) => setReason(x.target.value)} aria-label="Why it is sent back" className={areaCls(e.reject_reason)} />
        </Field>
      )}
    </StepDrawer>
  );
}

/** When a logged truck left the site: now, unless changed. */
function TruckExitDrawer({ pour, truck, onClose, onDone }: { pour: PourDetail; truck: Truck; onClose: () => void; onDone: (d: PourDetail) => void }) {
  const s = useRun(onDone, 'Exit time saved');
  const [exit, setExit] = React.useState(() => toLocalInput(truck.exit_time ? new Date(truck.exit_time) : new Date()));
  const submit = () => {
    const at = fromLocalInput(exit);
    // The input has no seconds: compare to the arrival's minute.
    const wrong = !at ? 'Pick the time' : truck.arrival_time && exit < toLocalInput(new Date(truck.arrival_time)) ? 'Exit cannot be before arrival' : '';
    void s.run(wrong ? { exit_time: wrong } : {}, () => api.setTruckExit(pour.id, truck.id, at));
  };
  return (
    <StepDrawer open title={`Exit time${truck.vehicle_no ? ` of ${truck.vehicle_no}` : ''}`} onClose={onClose} busy={s.busy} cta="Save" onSubmit={submit} general={s.general || otherErrors(s.errors, (k) => k === 'exit_time')}>
      <Field label="Left site" required error={s.errors.exit_time}>
        <input type="datetime-local" value={exit} onChange={(x) => setExit(x.target.value)} aria-label="Left site" className={`${inputCls(s.errors.exit_time)} sm:max-w-xs`} />
      </Field>
    </StepDrawer>
  );
}

/** Finish: end time (now), and a reason when less than 95% of the planned quantity came. */
export function FinishDrawer({ open, pour, onClose, onDone }: { open: boolean; pour: PourDetail; onClose: () => void; onDone: (d: PourDetail) => void }) {
  const s = useRun(onDone, 'Pour finished');
  const [end, setEnd] = React.useState('');
  const [reason, setReason] = React.useState('');
  const { reset } = s;
  React.useEffect(() => { if (open) { setEnd(toLocalInput(new Date())); setReason(''); reset(); } }, [open, reset]);
  const short = Boolean(pour.planned_m3 && pour.actual_m3 < pour.planned_m3 * SHORTFALL_SHARE);
  const e = s.errors;
  return (
    <StepDrawer open={open} title={`Finish ${pour.number}`} onClose={onClose} busy={s.busy} cta="Finish pour" general={s.general || otherErrors(e, (k) => k === 'ended_at' || k === 'shortfall_reason')}
      onSubmit={() => void s.run(short && !reason.trim() ? { shortfall_reason: 'Say why less concrete came than planned' } : {},
        () => api.finish(pour.id, { ended_at: fromLocalInput(end), shortfall_reason: short ? reason.trim() : null }))}>
      <p className="text-sm text-fg"><span className="text-2xl font-bold tabular-nums">{m3(pour.actual_m3)}</span><span className="text-fg-muted"> of {m3(pour.planned_m3)} m³ planned</span></p>
      <Field label="Finished at" error={e.ended_at}>
        <input type="datetime-local" value={end} onChange={(x) => setEnd(x.target.value)} aria-label="Finished at" className={`${inputCls(e.ended_at)} sm:max-w-xs`} />
      </Field>
      {short && (
        <Field label="Why less than planned" required error={e.shortfall_reason}>
          <textarea rows={3} maxLength={1000} value={reason} onChange={(x) => setReason(x.target.value)} aria-label="Why less than planned" className={areaCls(e.shortfall_reason)} />
        </Field>
      )}
    </StepDrawer>
  );
}

/** The trucks of a pour: challan, vehicle, timing, m³, slump, temperature, status and warnings; send back or take back while pouring. */
export function TrucksSection({ pour, settings, onChange }: { pour: PourDetail; settings: ConcreteSettings | null; onChange: (d: PourDetail) => void }) {
  const [adding, setAdding] = React.useState(false);
  const [reason, setReason] = React.useState<ReasonKind | null>(null);
  const [leaving, setLeaving] = React.useState<Truck | null>(null);
  const [taking, setTaking] = React.useState<number | null>(null);
  const live = pour.status === 'pouring' && pour.can.truck;

  const takeBack = async (t: Truck) => {
    setTaking(t.id);
    try { onChange(await api.setTruck(pour.id, t.id, { status: 'accepted' })); showSuccess('Truck taken back in'); } catch (err) { showError(messageOf(err)); } finally { setTaking(null); }
  };
  const label = (t: Truck, i: number) => t.challan_no ? `challan ${t.challan_no}` : t.vehicle_no || `truck ${i + 1}`;
  const accepted = pour.trucks.filter((t) => t.status === 'accepted').length;

  return (
    <Box title={`Trucks · ${accepted} accepted · ${m3(pour.actual_m3)} m³`} right={live ? <Btn icon={Plus} onClick={() => setAdding(true)} className="h-10 px-4">Add truck</Btn> : undefined}>
      {!pour.trucks.length ? <p className="text-xs text-fg-muted">{live ? 'No trucks yet. Add each truck as it arrives.' : 'No trucks.'}</p> : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-xs sm:text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-fg-muted">
                {['Challan', 'Vehicle', 'Batching → arrival', 'Left site', 'm³', 'Slump', 'Temp', 'Status', ''].map((h) => <th key={h} className="border-b border-line px-2 py-2">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {pour.trucks.map((t, i) => {
                const mins = minutesBetween(t.batch_time, t.arrival_time);
                const out = t.status === 'rejected';
                return (
                  <tr key={t.id} className={cx('align-top', out && 'text-fg-muted')}>
                    <td className="border-b border-line/60 px-2 py-2">
                      <span className="font-semibold">{t.challan_no || '—'}</span>
                      {t.photos.length > 0 && <div className="mt-1"><PhotoGrid photos={t.photos} size="xs" /></div>}
                    </td>
                    <td className="border-b border-line/60 px-2 py-2 whitespace-nowrap">{t.vehicle_no || '—'}</td>
                    <td className="border-b border-line/60 px-2 py-2 whitespace-nowrap">
                      {t.batch_time ? formatTime(t.batch_time) : '—'} → {t.arrival_time ? formatTime(t.arrival_time) : '—'}
                      {mins !== null && <span className="block text-[11px] text-fg-muted">{mins} min</span>}
                    </td>
                    <td className="border-b border-line/60 px-2 py-2 whitespace-nowrap">
                      {pour.can.truck_exit
                        ? <Btn size="sm" variant="ghost" icon={LogOut} title="When the truck left the site" onClick={() => setLeaving(t)}>{t.exit_time ? formatTime(t.exit_time) : 'Add exit'}</Btn>
                        : t.exit_time ? formatTime(t.exit_time) : '—'}
                    </td>
                    <td className={cx('border-b border-line/60 px-2 py-2 font-semibold tabular-nums', out && 'line-through')}>{m3(t.m3)}</td>
                    <td className="border-b border-line/60 px-2 py-2 tabular-nums">{t.slump_mm ?? '—'}</td>
                    <td className="border-b border-line/60 px-2 py-2 tabular-nums">{t.temp_c === null ? '—' : `${t.temp_c}°`}</td>
                    <td className="border-b border-line/60 px-2 py-2">
                      <span className={cx('text-[11px] font-semibold', out ? 'text-[var(--tt-danger)]' : 'text-fg')}>{out ? 'Sent back' : 'Accepted'}</span>
                      {out && t.reject_reason && <span className="block max-w-[12rem] text-[11px] text-fg-muted">{t.reject_reason}</span>}
                      <div className="mt-1"><Warnings list={t.warnings} /></div>
                    </td>
                    <td className="border-b border-line/60 px-2 py-2 text-right">
                      {live && (out
                        ? <Btn size="sm" variant="ghost" icon={Undo2} loading={taking === t.id} onClick={() => void takeBack(t)}>Take back</Btn>
                        : <Btn size="sm" variant="ghost" icon={X} onClick={() => setReason({ truckId: t.id, label: label(t, i) })}>Send back</Btn>)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {live && <AddTruckDrawer open={adding} pour={pour} settings={settings} onClose={() => setAdding(false)} onDone={(d) => { setAdding(false); onChange(d); }} />}
      {leaving && <TruckExitDrawer pour={pour} truck={leaving} onClose={() => setLeaving(null)} onDone={(d) => { setLeaving(null); onChange(d); }} />}
      {reason && <ReasonDialog pour={pour} kind={reason} onClose={() => setReason(null)} onDone={(d) => { setReason(null); onChange(d); }} />}
    </Box>
  );
}
