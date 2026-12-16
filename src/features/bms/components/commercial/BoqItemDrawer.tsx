'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { areaCls, Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/commercial.api';
import type { BoqItem, CommercialMeta } from '../../api/commercial.api';
import { numOrNull } from '../../constants/commercial.constants';
import { StepDrawer } from '../pours/parts';
import { dropErrors, More, otherErrors, PickOne, SwitchRow } from '../ui';
import { numStr, RupeeInput } from './parts';

const FIELDS = ['code', 'description', 'unit', 'rate', 'work_type', 'source', 'grade'];

/** Add or change one BOQ item: number, what the work is, unit, rate; work type under More; concrete items count from pours. */
export function BoqItemDrawer({ open, siteId, item, meta, onClose, onDone }: {
  open: boolean; siteId: number; item: BoqItem | null; meta: CommercialMeta | null; onClose: () => void; onDone: (i: BoqItem) => void;
}) {
  const [code, setCode] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [unit, setUnit] = React.useState<string | null>(null);
  const [rate, setRate] = React.useState('');
  const [workType, setWorkType] = React.useState<string | null>(null);
  const [pour, setPour] = React.useState(false);
  const [grade, setGrade] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setCode(item?.code || ''); setDescription(item?.description || ''); setUnit(item?.unit || null); setRate(numStr(item?.rate));
    setWorkType(item?.work_type || null); setPour(item?.source === 'pour'); setGrade(item?.grade || null);
    setErrors({}); setGeneral('');
  }, [open, item]);

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const units = meta?.units || [];
  const unitOptions = [...units, ...(unit && !units.includes(unit) ? [unit] : [])];
  const grades = meta?.grades || [];
  const workTypes = [...(meta?.work_types || []), ...(workType && !(meta?.work_types || []).includes(workType) ? [workType] : [])];

  async function save() {
    setGeneral('');
    const e: Record<string, string> = {};
    if (!code.trim()) e.code = 'Write the item number, like 2.1';
    if (!description.trim()) e.description = 'Write what the work is';
    if (!unit) e.unit = 'Pick the unit';
    const r = numOrNull(rate);
    if (r !== null && !(r >= 0)) e.rate = 'Rate in rupees, like 5200';
    if (pour && !grade) e.grade = 'Pick the concrete grade the pours count for';
    setErrors(e);
    if (Object.keys(e).length) return;
    const body = {
      site_id: siteId, code: code.trim(), description: description.trim(), unit: unit!, rate: r, work_type: workType,
      source: pour ? 'pour' as const : 'entered' as const, grade: pour ? grade : null,
    };
    setBusy(true);
    try {
      const out = item ? await api.updateBoq(item.id, body) : await api.createBoq(body);
      showSuccess(item ? 'Item saved' : 'Item added');
      onDone(out);
    } catch (err) {
      const f = fieldErrorsOf(err);
      setErrors(f.fields); setGeneral(f.general);
    } finally { setBusy(false); }
  }

  return (
    <StepDrawer open={open} title={item ? `Edit item ${item.code}` : 'Add a BOQ item'} onClose={onClose} busy={busy} cta={item ? 'Save' : 'Add item'}
      onSubmit={() => void save()} general={general || otherErrors(errors, (k) => FIELDS.includes(k))}>
      <Field label="Item no" required error={errors.code}>
        <input value={code} maxLength={40} autoFocus onChange={(e) => { setCode(e.target.value); clear('code'); }} aria-label="Item no" placeholder="2.1" className={`${inputCls(errors.code)} sm:max-w-[12rem]`} />
      </Field>
      <Field label="Description" required error={errors.description}>
        <textarea rows={2} maxLength={500} value={description} onChange={(e) => { setDescription(e.target.value); clear('description'); }} aria-label="Description" placeholder="RCC M25 in slabs and beams" className={areaCls(errors.description)} />
      </Field>
      <SwitchRow label="Counted from pours" hint={pour ? `Done quantity = m³ poured of grade ${grade || '…'}` : 'Off: the done quantity is measured (from phase 5)'}
        checked={pour} onChange={(v) => { setPour(v); if (v && !unit) setUnit('m³'); clear('source', 'grade'); }} />
      {pour && (
        <Field label="Concrete grade" required error={errors.grade} hint={grades.length ? undefined : 'No grades yet. Add them in BMS settings › Concrete.'}>
          {grades.length > 0 && <PickOne<string> label="Concrete grade" value={grade} error={errors.grade} options={grades.map((g) => ({ value: g, label: g }))} onChange={(v) => { setGrade(v); clear('grade'); }} />}
        </Field>
      )}
      <Field label="Unit" required error={errors.unit}>
        <PickOne<string> label="Unit" value={unit} error={errors.unit} options={unitOptions.map((u) => ({ value: u, label: u }))} onChange={(v) => { setUnit(v); clear('unit'); }} />
      </Field>
      <Field label={unit ? `Rate per ${unit}` : 'Rate'} error={errors.rate} hint="Leave empty if not agreed yet">
        <RupeeInput value={rate} onChange={(v) => { setRate(v); clear('rate'); }} error={errors.rate} label="Rate" className="sm:max-w-[14rem]" />
      </Field>
      <More open={Boolean(item?.work_type) || Boolean(errors.work_type)}>
        <Field label="Work type" error={errors.work_type} hint="Contracts pick their items by work type">
          <PickOne<string> label="Work type" value={workType} error={errors.work_type} many={20} placeholder="No work type"
            options={workTypes.map((w) => ({ value: w, label: w }))} onChange={(v) => { setWorkType(v === workType ? null : v); clear('work_type'); }} />
        </Field>
      </More>
    </StepDrawer>
  );
}
