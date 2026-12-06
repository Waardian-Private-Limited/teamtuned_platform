'use client';

import { Minus, Plus, RotateCcw } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Alert } from '@/components/ui/Alert';
import { Textarea } from '@/components/ui/Textarea';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { MAX_EXTRA_MINUTES, useExtraTime, type ExtraField } from '../../hooks/useExtraTime';
import type { DayDetail, ExtraTime } from '../../types/detailed.model';
import { longDayText, minutesText } from '../../utils/format';
import { controlClass } from './controls';
import { ImpactPanel } from './ImpactPanel';

interface Props {
  day: DayDetail;
  onClose: () => void;
  onSaved: () => void;
}

const STEP = 15;

const PAYOUT_TEXT: Record<ExtraTime['payout'], string> = {
  none: 'Not compensated',
  comp_off: 'Earns comp-off',
  paid: 'Paid in salary',
  employee_choice: 'Comp-off or pay, employee picks',
};

/** How the policy compensates it, and whether it waits for approval first. */
export function payoutText(x: ExtraTime) {
  return `${PAYOUT_TEXT[x.payout]}${x.payout !== 'none' && x.requiresApproval ? ' · needs approval' : ''}`;
}

/** One figure: −15 / +15 buttons around hours and minutes boxes, and "back to the policy" when HR set it before. */
function MinutesField({ label, hint, field, policyMinutes }: { label: string; hint: string; field: ExtraField; policyMinutes: number }) {
  const h = Math.floor(field.minutes / 60);
  const m = field.minutes % 60;
  const num = (v: string) => (v === '' ? 0 : Math.max(0, Number(v) || 0));
  const button = 'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-fg transition-colors hover:bg-bg-subtle disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <fieldset className={cx('rounded-xl border p-3', field.changed ? 'border-line-strong bg-bg-subtle/40' : 'border-line')}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <legend className="text-sm font-bold text-fg">{label}</legend>
        <span className="text-xs text-fg-muted">{hint}</span>
      </div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label={`${label}: ${STEP} minutes less`} className={button} disabled={field.toPolicy || field.minutes <= 0} onClick={() => field.set(field.minutes - STEP)}>
          <Minus className="h-4 w-4" />
        </button>
        <label className="flex min-w-0 flex-1 items-center gap-1.5">
          <input type="number" inputMode="numeric" min={0} max={24} value={h} disabled={field.toPolicy} aria-label={`${label} hours`}
            onChange={(e) => field.set(num(e.target.value) * 60 + m)} className={cx(controlClass, 'w-full text-center tabular-nums')} />
          <span className="text-xs font-semibold text-fg-muted">h</span>
        </label>
        <label className="flex min-w-0 flex-1 items-center gap-1.5">
          <input type="number" inputMode="numeric" min={0} max={59} step={5} value={m} disabled={field.toPolicy} aria-label={`${label} minutes`}
            onChange={(e) => field.set(h * 60 + Math.min(59, num(e.target.value)))} className={cx(controlClass, 'w-full text-center tabular-nums')} />
          <span className="text-xs font-semibold text-fg-muted">m</span>
        </label>
        <button type="button" aria-label={`${label}: ${STEP} minutes more`} className={button} disabled={field.toPolicy || field.minutes >= MAX_EXTRA_MINUTES} onClick={() => field.set(field.minutes + STEP)}>
          <Plus className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-fg-muted">
        <span>Now {minutesText(policyMinutes)}{field.setByHr ? ' (set by HR)' : ' (from the punches)'}</span>
        {field.setByHr && (
          <label className="inline-flex cursor-pointer select-none items-center gap-1.5 font-semibold text-fg">
            <input type="checkbox" checked={field.toPolicy} onChange={(e) => field.usePolicy(e.target.checked)} className="h-4 w-4 rounded border-line accent-[var(--tt-primary)]" />
            <RotateCcw className="h-3.5 w-3.5" /> Back to the policy
          </label>
        )}
      </div>
    </fieldset>
  );
}

function Form({ day, onClose, onSaved }: Props) {
  const x = day.extraTime;
  const f = useExtraTime(day.employee.id, day.date, x);
  const submit = async () => {
    if (await f.save()) {
      showSuccess('Extra time updated');
      onSaved();
      onClose();
    }
  };
  const button = 'inline-flex h-9 items-center justify-center rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm';
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidthClassName="max-w-lg"
      title={<div className="min-w-0"><h2 className="truncate text-base font-bold text-fg">Adjust extra time</h2><p className="text-xs text-fg-muted">{day.employee.name} · {longDayText(day.date)}</p></div>}
      footer={
        <>
          <button type="button" onClick={onClose} className={cx(button, 'border border-line bg-surface text-fg hover:bg-bg-subtle')}>Cancel</button>
          <button type="button" disabled={!f.canSave} onClick={submit} className={cx(button, 'bg-[var(--tt-primary)] text-[var(--tt-on-primary)] hover:bg-[var(--tt-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40')}>
            {f.saving ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-fg-muted">Raise or lower the time the day counts. It is then paid or credited the way the policy says, with its approval if the policy asks for one. The check-ins are not changed.</p>
        {x?.overtime.tracked && <MinutesField label="Overtime" hint={payoutText(x.overtime)} field={f.overtime} policyMinutes={x.overtime.minutes} />}
        {x?.nightOt.tracked && <MinutesField label="Night overtime" hint={payoutText(x.nightOt)} field={f.nightOt} policyMinutes={x.nightOt.minutes} />}
        {f.ready && <ImpactPanel impact={f.impact} loading={f.previewing} />}
        {f.error && <Alert message={f.error} />}
        <Textarea label="Reason" required rows={2} value={f.reason} maxLength={255} onChange={(e) => f.setReason(e.target.value)} hint="Saved on the day's history with your name and the time." />
      </div>
    </Dialog>
  );
}

export function ExtraTimeDialog(props: Props & { open: boolean }) {
  if (!props.open) return null;
  return <Form day={props.day} onClose={props.onClose} onSaved={props.onSaved} />;
}
