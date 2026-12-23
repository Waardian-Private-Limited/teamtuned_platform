'use client';

import React from 'react';
import type { RosterSlot } from '@/features/my-roster/types/roster.model';
import type { CompOffGrant, DayDetail } from '../types/detailed.model';
import { DayDialog } from './components/DayDialog';
import { CompOffDialog } from './components/CompOffDialog';
import { CompOffAmountDialog } from './components/CompOffAmountDialog';
import { OverrideDialog } from './components/OverrideDialog';
import { ExtraTimeDialog } from './components/ExtraTimeDialog';
import { PaidLeaveDialog } from './components/PaidLeaveDialog';

interface Props {
  employeeId: number | null;
  date: string | null;
  /** Bump to read the day again (something else changed it). */
  reloadKey?: number;
  onClose: () => void;
  /** Adds a "Monthly attendance" action; leave out where the month is already on screen. */
  onMonth?: (employeeId: number, month: string) => void;
  /** Called after an override was saved or removed. */
  onChanged?: () => void;
  /** What the roster planned for the day, when the employee is rostered. */
  roster?: RosterSlot[];
}

/**
 * One employee's day with its override form: everything about a single date, usable from any
 * screen that shows dates (the list, the month, the payroll calendar).
 */
export function DayPopup({ employeeId, date, reloadKey = 0, onClose, onMonth, onChanged, roster }: Props) {
  const [override, setOverride] = React.useState<DayDetail | null>(null);
  const [compOff, setCompOff] = React.useState<DayDetail | null>(null);
  const [compOffAmount, setCompOffAmount] = React.useState<{ day: DayDetail; grant: CompOffGrant } | null>(null);
  const [extraTime, setExtraTime] = React.useState<DayDetail | null>(null);
  const [paidLeave, setPaidLeave] = React.useState<DayDetail | null>(null);
  const [saved, setSaved] = React.useState(0);
  return (
    <>
      <DayDialog employeeId={employeeId} date={date} reloadKey={reloadKey + saved} childOpen={!!override || !!compOff || !!compOffAmount || !!extraTime || !!paidLeave} onClose={onClose} onMonth={onMonth} onOverride={setOverride} onCompOff={setCompOff} onPaidLeave={setPaidLeave} onExtraTime={setExtraTime} onCompOffAmount={(d, grant) => setCompOffAmount({ day: d, grant })} roster={roster} />
      {paidLeave && <PaidLeaveDialog day={paidLeave} onClose={() => setPaidLeave(null)} onSaved={() => { setSaved((v) => v + 1); onChanged?.(); }} />}
      {compOff && <CompOffDialog open day={compOff} onClose={() => setCompOff(null)} onSaved={() => { setSaved((v) => v + 1); onChanged?.(); }} />}
      {compOffAmount && <CompOffAmountDialog day={compOffAmount.day} grant={compOffAmount.grant} onClose={() => setCompOffAmount(null)} onSaved={() => { setSaved((v) => v + 1); onChanged?.(); }} />}
      {extraTime && <ExtraTimeDialog open day={extraTime} onClose={() => setExtraTime(null)} onSaved={() => { setSaved((v) => v + 1); onChanged?.(); }} />}
      {override && <OverrideDialog open day={override} onClose={() => setOverride(null)} onSaved={() => { setSaved((v) => v + 1); onChanged?.(); }} />}
    </>
  );
}
