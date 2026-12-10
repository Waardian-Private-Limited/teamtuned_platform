'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { TextField } from '@/components/ui/FormControls';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import * as api from '../../api/compensation.api';
import { currentMonth, month as monthText } from '../../utils/format';
import { Btn } from '../shared/Buttons';

interface Props {
  target: { seriesId: number; title: string; employee: string; repeatUntil: string | null } | null;
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Sets the last month a repeating payout pays, with a reason. Months after it already added and not yet on a
 * finalized or paid payslip are cancelled; paid months stay.
 */
export function StopRepeatDialog({ target, onClose, onSaved }: Props) {
  const [endMonth, setEndMonth] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [error, setError] = React.useState<{ end_month?: string; reason?: string }>({});
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!target) return;
    const now = currentMonth();
    setEndMonth(target.repeatUntil && target.repeatUntil < now ? target.repeatUntil : now);
    setReason('');
    setError({});
  }, [target]);

  if (!target) return null;
  const save = async () => {
    const found = { end_month: /^\d{4}-\d{2}$/.test(endMonth) ? undefined : 'Pick the last month', reason: reason.trim().length >= 3 ? undefined : 'Add a reason' };
    setError(found);
    if (found.end_month || found.reason) return;
    setBusy(true);
    try {
      const res = await api.stopRepeat(target.seriesId, endMonth, reason.trim());
      showSuccess(`Last month set to ${monthText(res.end_month)}${res.cancelled ? `, ${res.cancelled} later month${res.cancelled === 1 ? '' : 's'} cancelled` : ''}`);
      onSaved();
      onClose();
    } catch (err) {
      setError({ end_month: messageOf(err) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      maxWidthClassName="max-w-md"
      title={<div className="min-w-0"><h2 className="truncate text-sm font-bold text-fg sm:text-base">Stop repeating</h2><p className="text-xs text-fg-muted">{target.title} · {target.employee}</p></div>}
      footer={
        <>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn variant="danger" busy={busy} onClick={save}>Stop after this month</Btn>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-xs text-fg-muted sm:text-sm">
          Paid up to and including the month you pick. Later months not yet on a finalized payslip are cancelled. Months already paid stay.
          {target.repeatUntil ? ` It now ends in ${monthText(target.repeatUntil)}.` : ' It now repeats until the employee leaves.'}
        </p>
        <TextField label="Last month to pay" required type="month" value={endMonth} max={target.repeatUntil || undefined} onChange={setEndMonth} error={error.end_month} />
        <TextField label="Reason" required value={reason} maxLength={500} onChange={setReason} error={error.reason} placeholder="Allowance withdrawn, moved to another site…" />
      </div>
    </Dialog>
  );
}
