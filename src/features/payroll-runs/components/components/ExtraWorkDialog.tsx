'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Chip, TextField } from '@/components/ui/FormControls';
import { fieldErrorsOf } from '@/lib/api/errors';
import * as api from '../../api/payrollRuns.api';
import type { ExtraWorkPay } from '../../types/payrollRuns.model';
import { days as fmt } from '../../utils/format';

const btn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm disabled:cursor-not-allowed disabled:opacity-40';
const primary = `${btn} bg-[var(--tt-primary)] text-[var(--tt-on-primary)] hover:bg-[var(--tt-primary-hover)]`;
const danger = `${btn} bg-[var(--tt-danger)] text-white hover:opacity-90`;
const secondary = `${btn} border border-line bg-surface text-fg hover:bg-bg-subtle`;

const NAME: Record<ExtraWorkPay['type'], string> = { overtime: 'overtime', night_ot: 'night overtime', off_day: 'holiday & week-off work', extra_shift: 'extra shifts' };

/**
 * HR changes the extra work paid in a draft payroll: hours of overtime or night overtime, or days of holiday / week-off
 * work, added or taken off with a reason. The server prices the change by the employee's policy (rate, multiplier)
 * and recalculates the entry; the change is kept with who made it and when, and can be cancelled under Day adjustments.
 * `removeAll`: takes off every hour (or day) of the kind, so its earning leaves the payroll; only a reason is asked.
 */
export function ExtraWorkDialog({ employeeId, period, type, current, removeAll = false, onClose, onDone }: {
  employeeId: number;
  period: { start: string; end: string };
  type: ExtraWorkPay['type'];
  /** Hours (or days) paid now, after earlier changes. */
  current: number;
  removeAll?: boolean;
  onClose: () => void;
  onDone: (r: api.DayAdjustmentResultDto) => void;
}) {
  // Off-day work is counted in days and extra shifts in shifts (both to two decimals); overtime in hours.
  const isDays = type === 'off_day' || type === 'extra_shift';
  const unit = type === 'extra_shift' ? 'shifts' : isDays ? 'days' : 'hours';
  const [direction, setDirection] = React.useState<'add' | 'deduct'>('add');
  const [text, setText] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});

  const n = Number(text);
  // Days to two decimals: off-day work paid by the hour is counted in part days (1.38), which HR may round off.
  const step = isDays ? 0.01 : 0.25;
  const value = direction === 'add' ? n : -n;
  const after = n > 0 ? Math.round((current + value) * 100) / 100 : null;

  const missing = (): Record<string, string> => {
    const out: Record<string, string> = {};
    if (removeAll) {
      if (reason.trim().length < 3) out.reason = 'Add a reason (at least 3 characters): it shows in the payroll and the audit trail';
      return out;
    }
    if (!(n > 0) || Math.abs(n / step - Math.round(n / step)) > 1e-6) out.quantity = isDays ? `Enter ${unit} with at most two decimals, more than 0` : 'Enter hours in quarter hours (0.25), more than 0';
    else if (after !== null && after < 0) out.quantity = `Only ${fmt(current)} ${unit} are paid, so at most that can be taken off`;
    if (reason.trim().length < 3) out.reason = 'Add a reason (at least 3 characters): it shows in the payroll and the audit trail';
    return out;
  };

  const submit = async () => {
    const local = missing();
    if (Object.keys(local).length) { setErrors(local); return; }
    setBusy(true);
    setErrors({});
    try {
      const base = { employee_id: employeeId, period_start: period.start, period_end: period.end, kind: 'extra' as const, extra_type: type, reason: reason.trim() };
      onDone(await api.addDayAdjustment(removeAll ? { ...base, remove_all: true } : { ...base, quantity: value }));
    } catch (e) {
      const f = fieldErrorsOf(e);
      setErrors({ ...f.fields, form: f.general });
    } finally {
      setBusy(false);
    }
  };

  if (removeAll) {
    return (
      <Dialog open onClose={onClose} title={`Remove all ${NAME[type]}?`}
        footer={<><button type="button" className={secondary} onClick={onClose}>Cancel</button><button type="button" className={danger} disabled={busy} onClick={submit}>{busy ? 'Removing…' : 'Remove'}</button></>}>
        <div className="space-y-4">
          <p className="text-sm text-fg-muted">
            All <span className="font-semibold tabular-nums text-fg">{fmt(current)} {unit}</span> of {NAME[type]} and its pay come off this payroll.
            It is kept under Day adjustments with your reason; cancel it there to pay it again.
          </p>
          <TextField label="Reason (required)" value={reason} onChange={setReason} error={errors.reason} placeholder="e.g. Overtime not approved by the site manager" />
          {(errors.form || errors.quantity) && <p className="text-xs text-[var(--tt-danger)]">{errors.form || errors.quantity}</p>}
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog open onClose={onClose} title={`Change ${NAME[type]}`}
      footer={<><button type="button" className={secondary} onClick={onClose}>Cancel</button><button type="button" className={primary} disabled={busy} onClick={submit}>{busy ? 'Saving…' : 'Save and recalculate'}</button></>}>
      <div className="space-y-4">
        <p className="text-sm text-fg-muted">Paid now: <span className="font-semibold tabular-nums text-fg">{fmt(current)} {unit}</span>. The change is priced by the employee&apos;s policy and shows on the payslip with its reason.</p>
        <div className="flex gap-2">
          <Chip active={direction === 'add'} onClick={() => setDirection('add')}>Add {unit}</Chip>
          <Chip active={direction === 'deduct'} onClick={() => setDirection('deduct')}>Take off {unit}</Chip>
        </div>
        <TextField label={unit === 'shifts' ? 'Shifts' : isDays ? 'Days' : 'Hours'} type="number" min={step} step={step} value={text} onChange={setText} error={errors.quantity}
          hint={after !== null ? `${fmt(current)} → ${fmt(after)} ${unit}` : isDays ? 'Up to two decimals, e.g. 1, 0.5 or 0.38' : 'In quarter hours, e.g. 1.5 or 2.25'} />
        <TextField label="Reason (required)" value={reason} onChange={setReason} error={errors.reason} placeholder="e.g. Site manager confirmed 2 more hours on 18 Nov" />
        {errors.form && <p className="text-xs text-[var(--tt-danger)]">{errors.form}</p>}
      </div>
    </Dialog>
  );
}
