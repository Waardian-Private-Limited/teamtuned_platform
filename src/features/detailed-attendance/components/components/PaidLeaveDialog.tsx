'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Alert } from '@/components/ui/Alert';
import { Textarea } from '@/components/ui/Textarea';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { messageOf } from '@/lib/api/errors';
import * as api from '../../api/detailedAttendance.api';
import type { DayDetail } from '../../types/detailed.model';
import { longDayText } from '../../utils/format';

interface Props {
  day: DayDetail;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * HR grants the day as paid leave: the whole day is paid as leave, whatever the policy says and whatever leave the
 * employee has left (no balance is used). Asks why; your name and the reason stay on the day's history.
 */
export function PaidLeaveDialog({ day, onClose, onSaved }: Props) {
  const [reason, setReason] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.grantPaidLeave(day.employee.id, day.date, reason.trim());
      showSuccess('Granted as paid leave');
      onSaved();
      onClose();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setSaving(false);
    }
  };
  const button = 'inline-flex h-9 items-center justify-center rounded-lg px-4 text-xs font-semibold transition-colors sm:text-sm';
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidthClassName="max-w-md"
      title={<div className="min-w-0"><h2 className="truncate text-base font-bold text-fg">Grant paid leave</h2><p className="text-xs text-fg-muted">{day.employee.name} · {longDayText(day.date)}</p></div>}
      footer={
        <>
          <button type="button" onClick={onClose} className={cx(button, 'border border-line bg-surface text-fg hover:bg-bg-subtle')}>Cancel</button>
          <button type="button" disabled={saving || reason.trim().length < 3} onClick={submit} className={cx(button, 'bg-[var(--tt-primary)] text-[var(--tt-on-primary)] hover:bg-[var(--tt-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40')}>
            {saving ? 'Granting…' : 'Grant paid leave'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-fg-muted">
          The whole day is paid as leave. The policy and the employee&apos;s leave balance are not checked, and no balance is used.
          It shows as &ldquo;Paid leave (HR)&rdquo; in attendance, payroll and the payroll sheet. Overriding the day later removes it.
        </p>
        {error && <Alert message={error} />}
        <Textarea label="Reason" required rows={2} value={reason} maxLength={255} onChange={(e) => setReason(e.target.value)} hint="Saved on the day's history with your name." />
      </div>
    </Dialog>
  );
}
