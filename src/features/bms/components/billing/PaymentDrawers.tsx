'use client';

import React from 'react';
import { orgToday } from '@/lib/datetime';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/billing.api';
import type { BillDetail, Ledger, PaymentKind, PayMode } from '../../api/billing.api';
import type { Direction } from '../../api/commercial.api';
import { upload } from '../../api/inspections.api';
import { NEEDS_REFERENCE, PAY_MODE_LABEL, PAY_MODES, PROOF_FILES, referenceLabel } from '../../constants/billing.constants';
import { inr, numOrNull } from '../../constants/commercial.constants';
import { RupeeInput } from '../commercial/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, More, otherErrors, PickOne } from '../ui';
import { useStep } from './parts';

const uploadFile = (f: File) => upload(f);
/** Text for a ₹ box from a number (2 decimals at most). */
const moneyStr = (v: number | null | undefined) => (v === null || v === undefined || !(v > 0) ? '' : String(Math.round(v * 100) / 100));

export function paymentTitle(kind: PaymentKind, direction: Direction) {
  if (kind === 'retention') return 'Release retention';
  if (kind === 'advance') return direction === 'receivable' ? 'Advance received' : 'Give advance';
  return direction === 'receivable' ? 'Record money received' : 'Record payment';
}

const PAY_FIELDS = ['amount', 'paid_on', 'mode', 'reference', 'note', 'proof', 'bill_id', 'kind', 'contract_id'];

/**
 * Money paid or received on a contract: against a bill (up to what is due), a retention release (up to what is held)
 * or an advance (up to the contract's advance). Returns the contract's ledger.
 */
export function PaymentDrawer({ open, contractId, direction, kind, bill, max, onClose, onDone }: {
  open: boolean; contractId: number; direction: Direction; kind: PaymentKind;
  bill?: { id: number; number: string; due: number } | null;
  /** The most it may be: due, retention left or advance left. */
  max: number;
  onClose: () => void; onDone: (l: Ledger) => void;
}) {
  const title = paymentTitle(kind, direction);
  const s = useStep<Ledger>(onDone, kind === 'bill' ? (direction === 'receivable' ? 'Money received recorded' : 'Payment recorded') : 'Saved');
  const [amount, setAmount] = React.useState('');
  const [paidOn, setPaidOn] = React.useState('');
  const [mode, setMode] = React.useState<PayMode>('bank');
  const [reference, setReference] = React.useState('');
  const [proof, setProof] = React.useState<QsPhoto[]>([]);
  const [note, setNote] = React.useState('');
  const { reset, setErrors } = s;
  React.useEffect(() => {
    if (!open) return;
    setAmount(moneyStr(max)); setPaidOn(orgToday()); setMode('bank'); setReference(''); setProof([]); setNote(''); reset();
  }, [open, max, reset]);
  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const e = s.errors;
  const needRef = NEEDS_REFERENCE.includes(mode);

  const save = () => {
    const a = numOrNull(amount);
    const local: Record<string, string> = {};
    if (a === null || !(a > 0)) local.amount = 'Amount, like 250000';
    else if (a > max + 0.005) local.amount = `At most ${inr(max)}`;
    if (needRef && !reference.trim()) local.reference = `Write the ${referenceLabel(mode).toLowerCase()}`;
    void s.run(local, () => api.pay({
      contract_id: contractId, kind, bill_id: kind === 'bill' ? bill?.id ?? null : null, amount: a!, paid_on: paidOn || null, mode,
      reference: reference.trim() || null, note: note.trim() || null, proof: toPhotos(proof),
    }));
  };

  const maxText = kind === 'bill' ? `Due on ${bill?.number || 'the bill'}: ${inr(max)}` : kind === 'retention' ? `Retention held: ${inr(max)}` : `Advance still open: ${inr(max)}`;

  return (
    <StepDrawer open={open} title={title} onClose={onClose} busy={s.busy} cta="Save" onSubmit={save} general={s.general || otherErrors(e, (k) => PAY_FIELDS.slice(0, 6).includes(k))}>
      <Field label="Amount" required error={e.amount} hint={maxText}>
        <RupeeInput label="Amount" value={amount} error={e.amount} className="sm:max-w-[16rem]" onChange={(v) => { setAmount(v); clear('amount'); }} />
      </Field>
      <Field label="Date" error={e.paid_on}>
        <input type="date" value={paidOn} max={orgToday()} onChange={(x) => { setPaidOn(x.target.value); clear('paid_on'); }} aria-label="Date" className={`${inputCls(e.paid_on)} sm:max-w-xs`} />
      </Field>
      <Field label="How" required error={e.mode}>
        <PickOne<PayMode> label="How it was paid" value={mode} error={e.mode} options={PAY_MODES.map((m) => ({ value: m, label: PAY_MODE_LABEL[m] }))} onChange={(v) => { setMode(v); clear('mode', 'reference'); }} />
      </Field>
      {mode !== 'cash' && (
        <Field label={referenceLabel(mode)} required={needRef} error={e.reference}>
          <input value={reference} maxLength={100} onChange={(x) => { setReference(x.target.value); clear('reference'); }} aria-label={referenceLabel(mode)} className={`${inputCls(e.reference)} sm:max-w-sm`} />
        </Field>
      )}
      <Field label="Proof" error={e.proof} hint="Photo or PDF of the receipt or bank slip.">
        <PhotoPicker value={proof} max={3} upload={uploadFile} accept={PROOF_FILES} label="Add file" error={e.proof} ariaLabel="Add proof" onChange={(v) => { setProof(v); clear('proof'); }} />
      </Field>
      <More open={Boolean(e.note)}>
        <Field label="Note" error={e.note}>
          <textarea rows={2} maxLength={500} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
        </Field>
      </More>
    </StepDrawer>
  );
}

const CERT_FIELDS = ['person_name', 'designation', 'certified_on', 'certified_amount', 'proof', 'remark'];

/** The customer certified the bill: who, when, how much, and the signed copy (required). */
export function CertifyDrawer({ open, bill, onClose, onDone }: { open: boolean; bill: BillDetail; onClose: () => void; onDone: (b: BillDetail) => void }) {
  const s = useStep<BillDetail>(onDone, 'Certification recorded');
  const [name, setName] = React.useState('');
  const [designation, setDesignation] = React.useState('');
  const [on, setOn] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [proof, setProof] = React.useState<QsPhoto[]>([]);
  const [remark, setRemark] = React.useState('');
  const { reset, setErrors } = s;
  React.useEffect(() => {
    if (!open) return;
    setName(''); setDesignation(''); setOn(orgToday()); setAmount(moneyStr(bill.totals.net)); setProof([]); setRemark(''); reset();
  }, [open, bill.totals.net, reset]);
  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const e = s.errors;

  const save = () => {
    const a = numOrNull(amount);
    const local: Record<string, string> = {};
    if (!name.trim()) local.person_name = 'Who certified it';
    if (a !== null && !(a >= 0)) local.certified_amount = 'Amount they certified';
    if (!proof.length) local.proof = 'Add the signed copy (photo or PDF)';
    void s.run(local, () => api.certifyBill(bill.id, {
      person_name: name.trim(), designation: designation.trim() || null, certified_on: on || null, certified_amount: a, proof: toPhotos(proof), remark: remark.trim() || null,
    }));
  };

  return (
    <StepDrawer open={open} title="Customer certified" onClose={onClose} busy={s.busy} cta="Save" onSubmit={save} general={s.general || otherErrors(e, (k) => CERT_FIELDS.includes(k))}>
      <p className="text-xs text-fg-muted">{bill.number} · RA {bill.ra_no} · {bill.party.name}</p>
      <Field label="Who certified" required error={e.person_name}>
        <input value={name} maxLength={120} onChange={(x) => { setName(x.target.value); clear('person_name'); }} aria-label="Who certified" placeholder="Name" className={inputCls(e.person_name)} />
      </Field>
      <Field label="Their designation" error={e.designation}>
        <input value={designation} maxLength={80} onChange={(x) => setDesignation(x.target.value)} aria-label="Designation" placeholder="e.g. PMC engineer" className={inputCls(e.designation)} />
      </Field>
      <Field label="Date" error={e.certified_on}>
        <input type="date" value={on} max={orgToday()} onChange={(x) => { setOn(x.target.value); clear('certified_on'); }} aria-label="Date certified" className={`${inputCls(e.certified_on)} sm:max-w-xs`} />
      </Field>
      <Field label="Amount they certified" error={e.certified_amount} hint={`Bill net: ${inr(bill.totals.net)}`}>
        <RupeeInput label="Amount they certified" value={amount} error={e.certified_amount} className="sm:max-w-[16rem]" onChange={(v) => { setAmount(v); clear('certified_amount'); }} />
      </Field>
      <Field label="Signed copy" required error={e.proof}>
        <PhotoPicker value={proof} max={3} upload={uploadFile} accept={PROOF_FILES} label="Add file" error={e.proof} ariaLabel="Add signed copy" onChange={(v) => { setProof(v); clear('proof'); }} />
      </Field>
      <More open={Boolean(e.remark)}>
        <Field label="Their remark" error={e.remark}>
          <textarea rows={2} maxLength={500} value={remark} onChange={(x) => setRemark(x.target.value)} aria-label="Their remark" className={areaCls(e.remark)} />
        </Field>
      </More>
    </StepDrawer>
  );
}
