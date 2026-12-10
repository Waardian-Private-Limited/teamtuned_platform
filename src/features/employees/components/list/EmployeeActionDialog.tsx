'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { cx } from '@/theme/tokens';
import type { EmployeeListItemDto } from '../../types/employees.dto';
import type { StatusAction } from '../../hooks/useEmployeeStatus';
import { FieldMessage, TextField, labelClass, shellClass } from '@/components/ui/FormControls';
import { orgToday } from '@/lib/datetime';
import { listRecurringPayouts } from '@/features/compensation/api/compensation.api';
import type { RecurringPayoutDto } from '@/features/compensation/types/compensation.dto';

type RecurringEnd = { id: number; end_month: string };

interface EmployeeActionDialogProps {
  target: { employee: EmployeeListItemDto; action: StatusAction } | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: (details?: { exitDate?: string; reason?: string; recurringEnds?: RecurringEnd[] }) => void;
}

const COPY: Record<StatusAction, { title: string; body: string; cta: string; danger: boolean }> = {
  activate: { title: 'Activate employee', body: 'They can sign in and mark attendance again.', cta: 'Activate', danger: false },
  skip_onboarding: {
    title: 'Skip onboarding & activate',
    body: 'They become active now and can use the app fully. The onboarding form closes: personal, bank and document details they have not filled are not collected, so add them from Edit employee. A pending onboarding review is withdrawn.',
    cta: 'Skip & activate',
    danger: false,
  },
  deactivate: { title: 'Deactivate employee', body: 'Sign-in is blocked and active sessions end. Use this for long leave or suspension. You can activate again later.', cta: 'Deactivate', danger: true },
  terminate: { title: 'Terminate employee', body: 'Records the last working day and exit reason. Sign-in is blocked and the site budget is released. This cannot be undone.', cta: 'Terminate', danger: true },
  start_exit: { title: 'Start exit', body: '', cta: 'Start exit', danger: true },
  rehire: { title: 'Rehire employee', body: '', cta: 'Rehire', danger: false },
  delete: { title: 'Delete employee', body: 'Removes an employee who never completed onboarding. Use this only for a record added by mistake.', cta: 'Delete', danger: true },
};

export function EmployeeActionDialog({ target, busy, onClose, onConfirm }: EmployeeActionDialogProps) {
  const [exitDate, setExitDate] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [errors, setErrors] = React.useState<{ exitDate?: string; reason?: string }>({});
  // Payouts that repeat every month for this employee and are still running: HR picks the last month each pays.
  const [recurring, setRecurring] = React.useState<RecurringPayoutDto[]>([]);
  const [lastMonths, setLastMonths] = React.useState<Record<number, string>>({});

  React.useEffect(() => {
    if (!target) return;
    setExitDate(orgToday());
    setReason('');
    setErrors({});
    setRecurring([]);
    setLastMonths({});
    if (target.action !== 'terminate') return;
    let live = true;
    // Needs a compensation permission; without one the list is simply not shown.
    listRecurringPayouts(target.employee.id)
      .then((res) => { if (live) setRecurring(res.recurring.filter((r) => r.active)); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [target]);

  // A last month not picked follows the last working day's month, and never goes past the series' own end.
  const exitMonth = (exitDate || orgToday()).slice(0, 7);
  const lastMonthOf = (r: RecurringPayoutDto) => {
    const picked = lastMonths[r.id] || exitMonth;
    return r.end_month && r.end_month < picked ? r.end_month : picked;
  };

  if (!target) return null;
  const copy = COPY[target.action];
  const terminating = target.action === 'terminate';
  const skipping = target.action === 'skip_onboarding';

  const confirm = () => {
    if (skipping) return onConfirm({ reason: reason.trim() || undefined });
    if (!terminating) return onConfirm();
    const next = { exitDate: exitDate ? undefined : 'Last working day is required', reason: reason.trim() ? undefined : 'Reason is required' };
    setErrors(next);
    if (next.exitDate || next.reason) return;
    const recurringEnds = recurring.map((r) => ({ id: r.id, end_month: lastMonthOf(r) })).filter((e) => /^\d{4}-\d{2}$/.test(e.end_month));
    onConfirm({ exitDate, reason: reason.trim(), recurringEnds });
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={<h2 className="text-sm font-bold text-fg sm:text-base">{copy.title}</h2>}
      footer={
        <>
          <button type="button" onClick={onClose} className="inline-flex h-9 items-center justify-center rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-fg transition-colors hover:bg-bg-subtle sm:text-sm">
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={confirm}
            className={cx(
              'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-4.5 text-xs font-semibold shadow-xs transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm',
              copy.danger ? 'bg-[var(--tt-danger)] text-white hover:opacity-90' : 'bg-[var(--tt-primary)] text-[var(--tt-on-primary)] hover:bg-[var(--tt-primary-hover)]'
            )}
          >
            {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {copy.cta}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-fg-muted sm:text-sm">
          <span className="font-semibold text-fg">{target.employee.name}</span>
          {target.employee.employee_code ? ` (${target.employee.employee_code})` : ''}. {copy.body}
        </p>
        {skipping && (
          <div>
            <span className={labelClass}>Reason</span>
            <div className={cx(shellClass(false), 'h-auto py-2')}>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
                maxLength={500}
                placeholder="Joined before the app rollout, details collected on paper…"
                className="w-full resize-none border-none bg-transparent text-sm text-fg outline-none placeholder:text-fg-subtle focus:ring-0"
              />
            </div>
            <p className="mt-1 text-[11px] text-fg-muted">Optional. Shown in the employee's history.</p>
          </div>
        )}
        {terminating && (
          <>
            <TextField label="Last working day" required type="date" value={exitDate} onChange={setExitDate} error={errors.exitDate} />
            <div>
              <span className={labelClass}>Reason <span className="text-[var(--tt-danger)]">*</span></span>
              <div className={cx(shellClass(Boolean(errors.reason)), 'h-auto py-2')}>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  maxLength={500}
                  placeholder="Resigned, contract ended, absconding…"
                  className="w-full resize-none border-none bg-transparent text-sm text-fg outline-none placeholder:text-fg-subtle focus:ring-0"
                />
              </div>
              <FieldMessage error={errors.reason} />
            </div>
            {recurring.length > 0 && (
              <div className="space-y-2 rounded-lg border border-line p-3">
                <div>
                  <p className="text-xs font-semibold text-fg sm:text-sm">Payouts that repeat every month</p>
                  <p className="text-[11px] text-fg-muted">Pick the last payroll month each is paid. Later months are cancelled.</p>
                </div>
                {recurring.map((r) => (
                  <div key={r.id} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="min-w-0 text-xs text-fg">
                      <span className="font-semibold">{r.title}</span> · ₹{r.amount.toLocaleString('en-IN')} a month
                      {r.end_month ? <span className="text-fg-muted"> · ends {r.end_month}</span> : null}
                    </span>
                    <input
                      type="month"
                      aria-label={`Last month for ${r.title}`}
                      value={lastMonthOf(r)}
                      max={r.end_month || undefined}
                      onChange={(e) => setLastMonths((m) => ({ ...m, [r.id]: e.target.value }))}
                      className="h-8 rounded-lg border border-line bg-surface px-2 text-xs text-fg"
                    />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
