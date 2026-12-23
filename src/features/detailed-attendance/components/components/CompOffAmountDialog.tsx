'use client';

import React from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Alert } from '@/components/ui/Alert';
import { Textarea } from '@/components/ui/Textarea';
import { cx } from '@/theme/tokens';
import { showSuccess } from '@/lib/toast';
import { messageOf } from '@/lib/api/errors';
import * as api from '../../api/detailedAttendance.api';
import type { CompOffGrant, DayDetail } from '../../types/detailed.model';
import { daysText, longDayText, otherAmount } from '../../utils/format';

interface Props {
  day: DayDetail;
  grant: CompOffGrant;
  onClose: () => void;
  onSaved: () => void;
}

/** Changes a comp-off already granted from half a day to a full day, or back, with a reason. The check-ins stay as they are. */
export function CompOffAmountDialog({ day, grant, onClose, onSaved }: Props) {
  const [note, setNote] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const units = otherAmount(grant.units);
  const name = units === 1 ? 'full day' : 'half day';

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.changeCompOff(day.employee.id, day.date, grant.id, { units, note: note.trim() });
      showSuccess(`Comp-off changed to ${name}`);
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
      title={<div className="min-w-0"><h2 className="truncate text-base font-bold text-fg">Change comp-off to {name}</h2><p className="text-xs text-fg-muted">{day.employee.name} · {longDayText(day.date)}</p></div>}
      footer={
        <>
          <button type="button" onClick={onClose} className={cx(button, 'border border-line bg-surface text-fg hover:bg-bg-subtle')}>Cancel</button>
          <button type="button" disabled={saving || !note.trim()} onClick={submit} className={cx(button, 'bg-[var(--tt-primary)] text-[var(--tt-on-primary)] hover:bg-[var(--tt-primary-hover)] disabled:cursor-not-allowed disabled:opacity-40')}>
            {saving ? 'Saving…' : `Change to ${name}`}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-fg">
          <span className="font-bold tabular-nums">{daysText(grant.units)} → {daysText(units)} day{units === 1 ? '' : 's'}</span>
          <span className="block text-xs text-fg-muted">The comp-off balance is updated at once. Check-in and check-out times are not changed.</span>
        </p>
        {error && <Alert message={error} />}
        <Textarea label="Reason" required rows={2} value={note} maxLength={255} onChange={(e) => setNote(e.target.value)} hint="Saved on the day's history with your name, so anyone can see why." />
      </div>
    </Dialog>
  );
}
