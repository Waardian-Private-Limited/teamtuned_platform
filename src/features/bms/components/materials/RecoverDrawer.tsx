'use client';

import React from 'react';
import { areaCls, Field } from '@/features/quality-safety/components/parts';
import * as api from '../../api/materials.api';
import type { ReconRow, Recovery } from '../../api/materials.api';
import { inr, numOrNull, qtyText } from '../../constants/commercial.constants';
import { NumInput, RupeeInput } from '../commercial/parts';
import { useStep } from '../billing/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, otherErrors, PickOne } from '../ui';

const FIELDS = ['contract_id', 'quantity', 'rate', 'note', 'reason'];
const short = (v: number) => String(Math.round(v * 1000) / 1000);

/**
 * Charge the extra use to the contractor on one of their contracts (deducted from their next bill), or settle it
 * without charge (reason). Quantity defaults to what is still open; rate to the material's.
 */
export function RecoverDrawer({ open, mode, row, siteId, to, onClose, onDone }: {
  open: boolean; mode: 'charge' | 'waive'; row: ReconRow; siteId: number; to: string; onClose: () => void; onDone: (r: Recovery) => void;
}) {
  const waive = mode === 'waive';
  const s = useStep<Recovery>(onDone, waive ? 'Marked as not charged' : 'Charged. It comes off their next bill.');
  const [contractId, setContractId] = React.useState<number | null>(null);
  const [qty, setQty] = React.useState('');
  const [rate, setRate] = React.useState('');
  const [text, setText] = React.useState('');
  const { reset, setErrors } = s;
  React.useEffect(() => {
    if (!open) return;
    reset();
    setContractId(row.contracts.length === 1 ? row.contracts[0].id : null); setQty(short(row.to_recover)); setRate(row.rate ? String(row.rate) : ''); setText('');
  }, [open, row, reset]);
  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const e = s.errors;
  const unit = row.material.unit;
  const q = numOrNull(qty);
  const r = numOrNull(rate);

  const save = () => {
    const local: Record<string, string> = {};
    if (!waive && !contractId) local.contract_id = 'Pick the contract';
    if (q === null || !(q > 0)) local.quantity = 'How much';
    else if (q > row.to_recover + 0.0005) local.quantity = `At most ${qtyText(row.to_recover)} ${unit}`;
    if (!waive && (r === null || !(r > 0))) local.rate = 'Set the recovery rate';
    if (waive && !text.trim()) local.reason = 'Say why it is not charged';
    void s.run(local, () => api.recover({
      site_id: siteId, party_id: row.party!.id, material_id: row.material.id, contract_id: waive ? null : contractId, to, quantity: q,
      ...(waive ? { waive: true, reason: text.trim() } : { rate: r, note: text.trim() || null }),
    }));
  };

  return (
    <StepDrawer open={open} title={waive ? 'Do not charge' : 'Charge material'} onClose={onClose} busy={s.busy} cta={waive ? 'Do not charge' : 'Charge'} onSubmit={save}
      general={s.general || otherErrors(e, (k) => FIELDS.includes(k))}>
      <p className="text-sm text-fg"><span className="font-semibold">{row.party?.name}</span> · {row.material.name}</p>
      <p className="text-xs text-fg-muted">Used {qtyText(row.actual)} {unit}, allowed {qtyText(row.allowed)} {unit}. Still open: <span className="font-semibold text-fg">{qtyText(row.to_recover)} {unit}</span>.</p>
      {!waive && (
        <Field label="Contract" required error={e.contract_id} hint="It comes off the next bill of this contract.">
          {row.contracts.length ? (
            <PickOne<number> label="Contract" value={contractId} error={e.contract_id} many={8} placeholder="Pick the contract"
              options={row.contracts.map((c) => ({ value: c.id, label: `${c.number} · ${c.title}` }))} onChange={(v) => { setContractId(v); clear('contract_id'); }} />
          ) : <p className="text-xs text-fg-muted">No active contract with them at this site.</p>}
        </Field>
      )}
      <Field label="Quantity" required error={e.quantity} hint={`At most ${qtyText(row.to_recover)} ${unit}.`}>
        <NumInput label="Quantity" value={qty} error={e.quantity} suffix={unit} className="sm:max-w-[14rem]" onChange={(v) => { setQty(v); clear('quantity'); }} />
      </Field>
      {!waive && (
        <Field label={`Rate per ${unit}`} required error={e.rate} hint={q !== null && r !== null && q > 0 && r > 0 ? `Amount: ${inr(Math.round(q * r * 100) / 100)}` : undefined}>
          <RupeeInput label="Rate" value={rate} error={e.rate} className="sm:max-w-[12rem]" onChange={(v) => { setRate(v); clear('rate'); }} />
        </Field>
      )}
      <Field label={waive ? 'Why not charged' : 'Note'} required={waive} error={waive ? e.reason : e.note}>
        <textarea rows={3} maxLength={1000} value={text} onChange={(x) => { setText(x.target.value); clear('reason', 'note'); }} aria-label={waive ? 'Why not charged' : 'Note'}
          placeholder={waive ? 'Wastage was due to design change' : ''} className={areaCls(waive ? e.reason : e.note)} />
      </Field>
    </StepDrawer>
  );
}
