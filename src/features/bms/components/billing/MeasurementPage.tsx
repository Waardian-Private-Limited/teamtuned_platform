'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, Pencil, Send, SquarePen, Undo2, XCircle } from 'lucide-react';
import { formatDateTime, orgToday } from '@/lib/datetime';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { LevelStepper } from '@/features/quality-safety/components/CasePage';
import { areaCls, Field, inputCls, PhotoGrid } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { QsApproval, QsPhoto } from '@/features/quality-safety/types/qs.types';
import { shortDate, toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/billing.api';
import type { MeasurementDetail } from '../../api/billing.api';
import { DIRECTION_LABEL, numOrNull, qtyText } from '../../constants/commercial.constants';
import { NumInput, numStr } from '../commercial/parts';
import { Box, Fact, StepDrawer } from '../pours/parts';
import { dropErrors, otherErrors, PickOne } from '../ui';
import { PhotosField } from './AddMeasurementDrawer';
import { qtyWithUnit } from './MeasurementsPage';
import { decisionWords, MeasurementStatusPill, ReasonDialog, unitOf, useStep, workOf } from './parts';

/** Who acted on the approval, with their notes. */
export function ApprovalNotes({ approval }: { approval: QsApproval }) {
  const acted = approval.steps.flatMap((s) => s.approvers.filter((a) => a.acted_at).map((a) => ({ ...a, level: s.name })));
  if (!acted.length) return <p className="text-xs text-fg-muted">No one has acted yet.</p>;
  return (
    <ul className="space-y-2">
      {acted.map((a, i) => (
        <li key={`${i}-${a.name}`} className="text-xs">
          <p className="text-fg"><span className="font-semibold">{a.name || 'Someone'}</span><span className="text-fg-muted"> · {a.level} · {a.status.replace(/_/g, ' ')}</span></p>
          <p className="text-[11px] text-fg-muted">{formatDateTime(a.acted_at)}</p>
          {a.note && <p className="mt-0.5 whitespace-pre-wrap text-fg">{a.note}</p>}
        </li>
      ))}
    </ul>
  );
}

const EDIT_FIELDS = ['quantity', 'work_date', 'details', 'note', 'photos'];

/** Fix a measurement sent back: quantity, date, how it was measured, note and photos. Send it again after. */
function EditDrawer({ open, m, onClose, onDone }: { open: boolean; m: MeasurementDetail; onClose: () => void; onDone: (d: MeasurementDetail) => void }) {
  const s = useStep<MeasurementDetail>(onDone, 'Saved');
  const [quantity, setQuantity] = React.useState('');
  const [workDate, setWorkDate] = React.useState('');
  const [details, setDetails] = React.useState('');
  const [note, setNote] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const { reset, setErrors } = s;
  React.useEffect(() => {
    if (!open) return;
    setQuantity(numStr(Math.abs(m.quantity))); setWorkDate(m.work_date || orgToday()); setDetails(m.details || ''); setNote(m.note || ''); setPhotos(m.photos); reset();
  }, [open, m, reset]);
  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const minus = Boolean(m.corrects_id) && m.quantity < 0;
  const e = s.errors;
  const save = () => {
    const q = numOrNull(quantity);
    void s.run(q === null || !(q > 0) ? { quantity: 'Quantity done, like 12.5' } : {}, () => api.updateMeasurement(m.id, {
      quantity: minus ? -q! : q!, work_date: workDate || null, details: details.trim() || null, note: note.trim() || null, photos: toPhotos(photos),
    }));
  };
  return (
    <StepDrawer open={open} title={`Fix ${m.number}`} onClose={onClose} busy={s.busy} cta="Save" onSubmit={save} general={s.general || otherErrors(e, (k) => EDIT_FIELDS.includes(k))}>
      <p className="text-xs text-fg-muted">{workOf(m)} · {m.place}</p>
      <Field label={m.kind === 'stage' ? 'Share of the level done' : minus ? 'Quantity taken off' : 'Quantity done'} required error={e.quantity}>
        <NumInput label="Quantity" value={quantity} error={e.quantity} suffix={unitOf(m)} className="sm:max-w-[14rem]" onChange={(v) => { setQuantity(v); clear('quantity'); }} />
      </Field>
      <Field label="How it was measured" error={e.details}>
        <input value={details} maxLength={500} onChange={(x) => setDetails(x.target.value)} aria-label="How it was measured" className={inputCls(e.details)} />
      </Field>
      <Field label="Work date" error={e.work_date}>
        <input type="date" value={workDate} max={orgToday()} onChange={(x) => { setWorkDate(x.target.value); clear('work_date'); }} aria-label="Work date" className={`${inputCls(e.work_date)} sm:max-w-xs`} />
      </Field>
      <PhotosField value={photos} onChange={setPhotos} error={e.photos} />
      <Field label={m.corrects_id ? 'Why it is corrected' : 'Note'} error={e.note}>
        <textarea rows={2} maxLength={1000} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
      </Field>
    </StepDrawer>
  );
}

/** A correction of a certified measurement: add or take off a quantity, and why. It is certified like any entry. */
function CorrectDrawer({ open, m, onClose, onDone }: { open: boolean; m: MeasurementDetail; onClose: () => void; onDone: (d: MeasurementDetail) => void }) {
  const s = useStep<MeasurementDetail>(onDone, '');
  const [way, setWay] = React.useState<'add' | 'less'>('less');
  const [quantity, setQuantity] = React.useState('');
  const [note, setNote] = React.useState('');
  const [details, setDetails] = React.useState('');
  const [workDate, setWorkDate] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const { reset, setErrors } = s;
  React.useEffect(() => { if (open) { setWay('less'); setQuantity(''); setNote(''); setDetails(''); setWorkDate(orgToday()); setPhotos([]); reset(); } }, [open, reset]);
  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const live = m.quantity + m.corrections.filter((c) => c.status !== 'rejected').reduce((a, c) => a + c.quantity, 0);
  const e = s.errors;
  const save = () => {
    const q = numOrNull(quantity);
    const local: Record<string, string> = {};
    if (q === null || !(q > 0)) local.quantity = way === 'less' ? 'How much to take off' : 'How much to add';
    else if (way === 'less' && q > live + 1e-9) local.quantity = `Cannot take off more than ${qtyText(live)}`;
    if (!note.trim()) local.note = 'Say why it is corrected';
    void s.run(local, () => api.correctMeasurement(m.id, {
      quantity: way === 'less' ? -q! : q!, note: note.trim(), work_date: workDate || null, details: details.trim() || null, photos: toPhotos(photos),
    }));
  };
  return (
    <StepDrawer open={open} title={`Correct ${m.number}`} onClose={onClose} busy={s.busy} cta="Send to certify" onSubmit={save}
      general={s.general || otherErrors(e, (k) => ['quantity', 'note', 'work_date', 'details', 'photos'].includes(k))}>
      <p className="text-xs text-fg-muted">{workOf(m)} · {m.place} · now <span className="font-semibold text-fg">{qtyText(live)} {unitOf(m)}</span></p>
      <Field label="Change" required>
        <PickOne<'add' | 'less'> label="Change" value={way} options={[{ value: 'less', label: 'Take off' }, { value: 'add', label: 'Add more' }]} onChange={(v) => { setWay(v); clear('quantity'); }} />
      </Field>
      <Field label={way === 'less' ? 'Quantity to take off' : 'Quantity to add'} required error={e.quantity}>
        <NumInput label="Quantity" value={quantity} error={e.quantity} suffix={unitOf(m)} className="sm:max-w-[14rem]" onChange={(v) => { setQuantity(v); clear('quantity'); }} />
      </Field>
      <Field label="Why" required error={e.note}>
        <textarea rows={2} maxLength={1000} value={note} onChange={(x) => { setNote(x.target.value); clear('note'); }} aria-label="Why it is corrected" placeholder="Re-measured with the client" className={areaCls(e.note)} />
      </Field>
      <Field label="How it was measured" error={e.details}>
        <input value={details} maxLength={500} onChange={(x) => setDetails(x.target.value)} aria-label="How it was measured" className={inputCls(e.details)} />
      </Field>
      <Field label="Work date" error={e.work_date}>
        <input type="date" value={workDate} max={orgToday()} onChange={(x) => { setWorkDate(x.target.value); clear('work_date'); }} aria-label="Work date" className={`${inputCls(e.work_date)} sm:max-w-xs`} />
      </Field>
      <PhotosField value={photos} onChange={setPhotos} error={e.photos} />
    </StepDrawer>
  );
}

const SOURCE_TEXT = { manual: 'Entered', pour: 'From a pour', inspection: 'From an approved stage' } as const;

/** One measurement: what, where, how much, its photos, approval, corrections and bill; actions as the server allows. */
export function MeasurementPage({ id }: { id: number }) {
  const base = useQsBase();
  const router = useRouter();
  const { data: m, loading, error, setData } = useAsync(() => api.measurement(id), [id]);
  const [decide, setDecide] = React.useState<'approve' | 'send_back' | 'reject' | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [correcting, setCorrecting] = React.useState(false);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);

  if (loading && !m) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-64 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !m) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Measurement not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const can = m.can;
  const submit = () => setConfirm({
    title: `Send ${m.number} to certify?`, body: 'It goes to the people who certify measurements.', cta: 'Send',
    run: async () => {
      try { setData(await api.submitMeasurement(m.id)); showSuccess('Sent to certify'); } catch (e) {
        const f = fieldErrorsOf(e); showError(f.general || Object.values(f.fields)[0] || messageOf(e));
      }
    },
  });
  const decideCall = (text: string) => (decide === 'approve' ? api.approveMeasurement(m.id, text) : decide === 'send_back' ? api.sendBackMeasurement(m.id, text) : api.rejectMeasurement(m.id, text));
  const hasApproval = Boolean(m.approval && m.approval.steps.length);

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <Link href={`${base}/measurements`} aria-label="Back to measurements" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{m.number}</h1>
                <MeasurementStatusPill status={m.status} />
                {m.corrects_id && <span className="text-[11px] font-semibold text-fg-muted">Correction</span>}
              </div>
              <p className="text-sm font-semibold text-fg">{workOf(m)}</p>
              <p className="text-xs text-fg sm:text-[13px]"><span className="font-semibold">{m.place}</span><span className="text-fg-muted"> · {m.site.name}</span></p>
              <p className="text-lg font-extrabold tabular-nums text-fg">{qtyWithUnit(m)}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {can.approve && <Btn icon={Check} onClick={() => setDecide('approve')} className="h-10 px-4">Certify</Btn>}
            {can.send_back && <Btn variant="secondary" icon={Undo2} onClick={() => setDecide('send_back')} className="h-10">Send back</Btn>}
            {can.reject && <Btn variant="secondary" icon={XCircle} onClick={() => setDecide('reject')} className="h-10">Reject</Btn>}
            {can.edit && <Btn variant="secondary" icon={Pencil} onClick={() => setEditing(true)} className="h-10">Edit</Btn>}
            {can.submit && <Btn icon={Send} onClick={submit} className="h-10 px-4">Send to certify</Btn>}
            {can.correct && <Btn variant="secondary" icon={SquarePen} onClick={() => setCorrecting(true)} className="h-10">Correct</Btn>}
          </div>
        </div>
        {hasApproval && <div className="border-t border-line pt-3"><LevelStepper approval={m.approval!} /></div>}
      </header>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Fact label="Contract">{m.contract.number} · {m.contract.title}</Fact>
              <Fact label={DIRECTION_LABEL[m.contract.direction]}>{m.contract.party.name}</Fact>
              <Fact label="Work date">{m.work_date ? shortDate(m.work_date) : '—'}</Fact>
              <Fact label="Measured by">{m.measured_by.name || '—'}</Fact>
              <Fact label="Taken from">{SOURCE_TEXT[m.source] || m.source}</Fact>
              {m.certified_at && <Fact label="Certified">{formatDateTime(m.certified_at)}</Fact>}
              <Fact label="Bill">
                {m.bill ? <Link href={`${base}/bills/${m.bill.id}`} className="font-semibold underline underline-offset-2">{m.bill.number}</Link> : <span className="text-fg-muted">Not billed yet</span>}
              </Fact>
              {m.corrects_id && <Fact label="Corrects"><Link href={`${base}/measurements/${m.corrects_id}`} className="font-semibold underline underline-offset-2">the first entry</Link></Fact>}
              {m.details && <div className="col-span-2 sm:col-span-3"><Fact label="How it was measured"><span className="whitespace-pre-wrap">{m.details}</span></Fact></div>}
              {m.note && <div className="col-span-2 sm:col-span-3"><Fact label={m.corrects_id ? 'Why it is corrected' : 'Note'}><span className="whitespace-pre-wrap">{m.note}</span></Fact></div>}
            </dl>
          </Box>

          <Box title={m.photos.length ? `Photos · ${m.photos.length}` : 'Photos'}>
            <PhotoGrid photos={m.photos} />
          </Box>

          {m.corrections.length > 0 && (
            <Box title={`Corrections · ${m.corrections.length}`}>
              <ul className="divide-y divide-line/60">
                {m.corrections.map((c) => (
                  <li key={c.id}>
                    <Link href={`${base}/measurements/${c.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-bg-subtle">
                      <span className="text-sm font-semibold text-fg">{c.number}</span>
                      <span className="flex items-center gap-3">
                        <span className="text-sm font-semibold tabular-nums text-fg">{qtyWithUnit({ quantity: c.quantity, kind: m.kind, item: m.item, corrects_id: m.id })}</span>
                        <MeasurementStatusPill status={c.status} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </Box>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <Box title="Approval">
            {m.approval && hasApproval ? <ApprovalNotes approval={m.approval} />
              : <p className="text-xs text-fg-muted">{m.status === 'draft' ? 'Sent back. Fix it and send it again.' : m.status === 'certified' ? 'Certified.' : 'No approval round.'}</p>}
          </Box>
        </div>
      </div>

      {decide && (
        <ReasonDialog<MeasurementDetail> words={decide === 'approve' ? { ...decisionWords('approve', 'measurement'), title: `Certify ${m.number}?`, cta: 'Certify', ok: 'Certified' } : decisionWords(decide, 'measurement')}
          field={decide === 'approve' ? 'note' : 'reason'} call={decideCall} onClose={() => setDecide(null)} onDone={(d) => { setDecide(null); setData(d); }} />
      )}
      {can.edit && <EditDrawer open={editing} m={m} onClose={() => setEditing(false)} onDone={(d) => { setEditing(false); setData(d); }} />}
      {can.correct && (
        <CorrectDrawer open={correcting} m={m} onClose={() => setCorrecting(false)}
          onDone={(d) => { setCorrecting(false); showSuccess(`${d.number} sent to certify`); router.push(`${base}/measurements/${d.id}`); }} />
      )}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
