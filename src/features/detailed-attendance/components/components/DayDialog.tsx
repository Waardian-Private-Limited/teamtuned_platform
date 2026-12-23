'use client';

import React, { useState } from 'react';
import { AlertTriangle, CalendarDays, CheckCircle2, ChevronDown, ChevronUp, Clock, Coffee, Hourglass, Lock, Moon, PencilLine, SlidersHorizontal, XCircle, Gift, TreePalm } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Alert } from '@/components/ui/Alert';
import { COMP_OFF_REASON, COMP_OFF_STATE, FLAG_TEXT, SCHEDULE_TEXT } from '../../constants/detailed.constants';
import { useDay } from '../../hooks/useDay';
import type { CompOffGrant, DayDetail } from '../../types/detailed.model';
import { clockText, dateTimeText, dayText, daysText, leaveText, longDayText, minutesText, punchTimeText, timeText } from '../../utils/format';
import { Avatar, Skeleton } from './controls';
import { CompOffGrantsList } from './CompOffGrantsList';
import { payoutText } from './ExtraTimeDialog';
import { PunchCard } from './PunchCard';
import { StatusBadge } from './StatusBadge';
import { RosteredLine } from '@/features/my-roster/components/RosterCodeChip';
import type { RosterSlot } from '@/features/my-roster/types/roster.model';

interface Props {
  employeeId: number | null;
  date: string | null;
  reloadKey: number;
  /** While the override form is open on top, Escape closes only that. */
  childOpen: boolean;
  onClose: () => void;
  onMonth?: (employeeId: number, month: string) => void;
  onOverride: (day: DayDetail) => void;
  /** Opens the comp-off grant form (asked before the override). */
  onCompOff?: (day: DayDetail) => void;
  /** Opens "Grant paid leave" (before comp-off): the day paid as leave, no policy, no balance. */
  onPaidLeave?: (day: DayDetail) => void;
  /** Opens the form that raises or lowers the day's overtime / night overtime. */
  onExtraTime?: (day: DayDetail) => void;
  /** Opens the form that changes a granted comp-off between half a day and a full day. */
  onCompOffAmount?: (day: DayDetail, grant: CompOffGrant) => void;
  /** What the roster planned for the day, when the employee is rostered. */
  roster?: RosterSlot[];
}

/** The day as loaded by whoever shows it, and what that screen offers to do with it. */
export interface DayViewProps {
  date: string | null;
  data: DayDetail | null;
  loading: boolean;
  error: string | null;
  /** While a form is open on top, Escape closes only that. */
  childOpen: boolean;
  onClose: () => void;
  /** The actions at the foot of the day, if the screen has any. */
  actions?: (day: DayDetail) => React.ReactNode;
  /** Offers "Adjust" on the extra-time row (HR screens only). */
  onExtraTime?: (day: DayDetail) => void;
  /** Offers "Change to half / full day" on a granted comp-off (HR screens only). */
  onCompOffAmount?: (day: DayDetail, grant: CompOffGrant) => void;
  /** What the roster planned for the day, when the employee is rostered. */
  roster?: RosterSlot[];
}

function Figure({
  label,
  value,
  hint,
  className = '',
  valueClassName = '',
}: {
  label: string;
  value: string;
  hint?: string;
  className?: string;
  valueClassName?: string;
}) {
  return (
    <div className={`min-w-0 rounded-xl border border-line p-3 ${className}`} title={value}>
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{label}</p>
      <p className={`mt-1 truncate font-extrabold leading-none tabular-nums text-fg ${valueClassName || 'text-lg'}`}>{value}</p>
      {hint && <p className="mt-1 truncate text-xs text-fg-muted">{hint}</p>}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-fg-muted">{title}</h3>
      {children}
    </section>
  );
}

const cutText = (p: string | null) => (p === 'full_day' ? 'a full day' : 'half a day');
const statusText = (s: string) => (s === 'Half-Day' ? 'Half day' : s);

/** What the employee's policy decided for the day, one plain line each, only the lines that apply. */
function policyLines(d: DayDetail): string[] {
  const day = d.day;
  if (!day) return [];
  const out: string[] = [];
  if (day.lateMark) {
    out.push(`Late by ${minutesText(day.lateMinutes)}${day.lateBeyondGraceMinutes ? ` (${minutesText(day.lateBeyondGraceMinutes)} past the grace time)` : ''}: late mark number ${day.lateMarkNumber}`);
    if (day.latePenalty) out.push(`Late-mark penalty: ${cutText(day.latePenalty)} is cut`);
  } else if (day.lateMinutes > 0) {
    out.push(`Arrived ${minutesText(day.lateMinutes)} after shift start${day.lateExcusedMinutes ? `, ${minutesText(day.lateExcusedMinutes)} excused` : ', within the allowed time'}`);
  }
  if (day.earlyMark) {
    out.push(`Left ${minutesText(day.earlyMinutes)} early: early-exit mark number ${day.earlyMarkNumber}`);
    if (day.earlyPenalty) out.push(`Early-exit penalty: ${cutText(day.earlyPenalty)} is cut`);
  }
  for (const f of day.flags) if (FLAG_TEXT[f]) out.push(FLAG_TEXT[f]);
  return out;
}

/** What the roster or policy expected of the day: the shift, a week off, a holiday, leave. */
function expectation(d: DayDetail): { value: string; hint?: string } {
  const sch = d.schedule;
  const day = d.day;
  const source = sch ? (sch.roster ? 'from the roster' : 'from the policy') : undefined;
  if (day && day.shiftStartAt && day.shiftEndAt) return { value: `${timeText(day.shiftStartAt, d.timezone)} – ${timeText(day.shiftEndAt, d.timezone)}`, hint: sch ? source : undefined };
  if (sch && sch.shift) return { value: `${clockText(sch.shift.start)} – ${clockText(sch.shift.end)}${sch.shift.endsNextDay ? ' (+1)' : ''}`, hint: source };
  if (sch && sch.flexible) return { value: 'Flexible', hint: 'no fixed shift' };
  if (sch && sch.kind !== 'working' && sch.kind !== 'absent') return { value: SCHEDULE_TEXT[sch.kind], hint: sch.roster ? 'from the roster' : undefined };
  return { value: '—' };
}

/** Last night's overtime and what it was worked out from, so HR can check it against the check-ins. */
function NightOtLine({ d }: { d: DayDetail }) {
  const n = d.nightOtYesterday;
  const tz = d.timezone;
  const level = n && n.level === 'full' ? ' · counts as a full day' : n && n.level === 'half' ? ' · counts as a half day' : '';
  const span = (inAt: string | null, outAt: string | null, workDate: string) =>
    `${inAt ? timeText(inAt, tz) : '—'} – ${outAt ? punchTimeText(outAt, workDate, tz) : 'not ended'}`;
  return (
    <li className="flex items-start gap-2 text-fg">
      <Moon className="mt-0.5 h-4 w-4 shrink-0 text-fg-muted" />
      <span className="min-w-0">
        <span className="block">Worked night overtime last night, {minutesText(d.nightOtYesterdayMinutes)}{level}</span>
        {n && n.source === 'night_ot_session' && (
          <span className="block text-xs text-fg-muted">
            Night overtime check-in {n.sessions.map((x) => span(x.inAt, x.outAt, n.date)).join(', ')}
            {n.sessions.some((x) => !x.outAt) ? ' (not ended: counted up to the end of the night window)' : ''}
          </span>
        )}
        {n && n.source === 'work_session' && (
          <span className="block text-xs text-fg-muted">
            From {dayText(n.date)}&apos;s work session {span(n.sessions[0]?.inAt ?? null, n.sessions[0]?.outAt ?? null, n.date)}: the time after the shift
            {n.shiftEndAt ? ` ended at ${timeText(n.shiftEndAt, tz)}` : ''}
            {n.window ? `, inside the night window ${clockText(n.window.start)} – ${clockText(n.window.end)}` : ''}.
          </span>
        )}
      </span>
    </li>
  );
}

/** The day's regularization request: why the day reads the way it does when an approval decided it. */
function RegularizationNote({ d }: { d: DayDetail }) {
  const r = d.regularization;
  if (!r) return null;
  const asked = r.requestedInAt || r.requestedOutAt
    ? `Asked for ${r.requestedInAt ? timeText(r.requestedInAt, d.timezone) : '—'} – ${r.requestedOutAt ? punchTimeText(r.requestedOutAt, d.date, d.timezone) : '—'}`
    : null;
  if (r.status === 'approved') {
    return (
      <div className="rounded-xl border border-[var(--tt-success)] bg-[var(--tt-success-soft)] p-3">
        <p className="flex items-center gap-2 text-sm font-bold text-[var(--tt-success)]"><CheckCircle2 className="h-4 w-4 shrink-0" /> Regularized: request approved</p>
        <p className="mt-1 text-sm text-fg">
          {r.fromOldSystem
            ? 'Approved in the old system. The day keeps the status it gave, so it is paid as shown even without a check-out.'
            : 'The day is worked out again from the approved times.'}
        </p>
        {asked && <p className="mt-0.5 text-sm text-fg-muted">{asked}</p>}
        {r.reason && <p className="mt-0.5 text-sm text-fg-muted">Reason: {r.reason}</p>}
      </div>
    );
  }
  if (r.status === 'pending') {
    return (
      <div className="rounded-xl border border-[var(--tt-warning)] bg-bg-subtle/60 p-3">
        <p className="flex items-center gap-2 text-sm font-bold text-fg"><Hourglass className="h-4 w-4 shrink-0 text-[var(--tt-warning)]" /> Regularization waiting for approval</p>
        {asked && <p className="mt-0.5 text-sm text-fg-muted">{asked}</p>}
        {r.reason && <p className="mt-0.5 text-sm text-fg-muted">Reason: {r.reason}</p>}
      </div>
    );
  }
  if (r.status === 'rejected') {
    return (
      <div className="rounded-xl border border-line bg-bg-subtle/60 p-3">
        <p className="flex items-center gap-2 text-sm font-bold text-fg"><XCircle className="h-4 w-4 shrink-0 text-[var(--tt-danger)]" /> Regularization rejected</p>
        {r.rejectionReason && <p className="mt-0.5 text-sm text-fg-muted">Why: {r.rejectionReason}</p>}
      </div>
    );
  }
  return null;
}

function OverrideNote({ d }: { d: DayDetail }) {
  const o = d.override;
  if (!o) return null;
  // A status copied from the old system is not an HR change made here.
  if (o.reason === 'legacy_import') {
    if (d.regularization?.status === 'approved') return null;
    return (
      <div className="rounded-xl border border-line bg-bg-subtle/60 p-3">
        <p className="flex items-center gap-2 text-sm font-bold text-fg"><PencilLine className="h-4 w-4 shrink-0 text-fg-muted" /> Status from the old system{o.status ? `: ${statusText(o.status)}` : ''}</p>
        <p className="mt-0.5 text-sm text-fg-muted">Copied at the move to the new system. Set the day again here if it needs to change.</p>
      </div>
    );
  }
  if (o.reason === 'legacy_override') {
    return (
      <div className="rounded-xl border border-line bg-bg-subtle/60 p-3">
        <p className="flex items-center gap-2 text-sm font-bold text-fg"><PencilLine className="h-4 w-4 shrink-0 text-fg-muted" /> Set by HR in the old system{o.status ? `: ${statusText(o.status)}` : ''}</p>
      </div>
    );
  }
  const hours = o.inTime && o.outTime ? `Hours set to ${clockText(o.inTime)} – ${clockText(o.outTime)}` : null;
  const forced = o.status ? `marked ${statusText(o.status)}` : null;
  return (
    <div className="rounded-xl border border-line bg-bg-subtle/60 p-3">
      <p className="flex items-center gap-2 text-sm font-bold text-fg"><PencilLine className="h-4 w-4 shrink-0 text-fg-muted" /> Changed by {o.by || 'HR'}{o.at ? <span className="font-medium text-fg-muted"> · {dateTimeText(o.at, d.timezone)}</span> : null}</p>
      {(hours || forced) && <p className="mt-1 text-sm text-fg">{[hours, forced].filter(Boolean).join(', ')}</p>}
      {o.reason && <p className="mt-0.5 text-sm text-fg-muted">Reason: {o.reason}</p>}
    </div>
  );
}

/**
 * Overtime and night overtime the policy tracks: the time counted, how it is compensated and where its approval
 * stands, with "Adjust" for HR. Shown when there is some, or when HR could add it to a worked day.
 */
function ExtraTimeSection({ d, onAdjust }: { d: DayDetail; onAdjust?: (day: DayDetail) => void }) {
  const x = d.extraTime;
  if (!x) return null;
  const worked = d.punches.some((p) => !p.voided && p.kind === 'work');
  const canAdjust = !!onAdjust && d.canOverride && (x.overtime.tracked || x.nightOt.tracked);
  const rows = ([
    ['Overtime', x.overtime, ['overtime'], Clock],
    ['Night overtime', x.nightOt, ['night_ot'], Moon],
  ] as const).filter(([, e]) => e.tracked && (e.minutes > 0 || e.setByHr !== null || (canAdjust && worked)));
  if (!rows.length) return null;
  return (
    <Section title="Extra time">
      <ul className="divide-y divide-line rounded-xl border border-line">
        {rows.map(([label, e, reasons, Icon]) => {
          const grant = d.compOff.find((g) => (reasons as readonly string[]).includes(g.reason) && g.source !== 'manual');
          const state = grant ? COMP_OFF_STATE[grant.state] || grant.state : null;
          return (
            <li key={label} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2.5">
              <Icon aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
              <p className="min-w-0 flex-1 text-sm text-fg">
                <span className="font-semibold">{label}</span>
                <span className="text-fg-muted"> · {payoutText(e)}</span>
                {e.setByHr !== null && <span className="ml-1.5 rounded-md border border-line bg-bg-subtle px-1.5 py-0.5 text-[11px] font-semibold text-fg">Set by HR</span>}
              </p>
              <span className="text-sm font-bold tabular-nums text-fg">{e.minutes ? minutesText(e.minutes) : '—'}</span>
              {state && <span className="w-full pl-7 text-xs text-fg-muted sm:w-auto sm:pl-0">{state}</span>}
            </li>
          );
        })}
      </ul>
      {canAdjust && (
        <div className="mt-2 flex justify-end">
          <button type="button" onClick={() => onAdjust!(d)} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-xs font-semibold text-fg hover:bg-bg-subtle">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust extra time
          </button>
        </div>
      )}
    </Section>
  );
}

function HistorySection({ history, tz }: { history: DayDetail['history']; tz: string }) {
  const [open, setOpen] = useState(false);
  if (history.length === 0) return null;

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-surface">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between p-3.5 text-left transition-colors hover:bg-bg-subtle/50"
      >
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-fg-muted">History</h3>
          <span className="rounded-full bg-bg-subtle px-2 py-0.5 text-[11px] font-semibold text-fg-muted">
            {history.length} {history.length === 1 ? 'event' : 'events'}
          </span>
        </div>
        <span className="text-fg-muted">
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </span>
      </button>

      {open && (
        <div className="border-t border-line bg-bg-subtle/20 p-3.5">
          <ol className="space-y-2.5 border-l border-line pl-4">
            {history.map((h) => (
              <li key={h.id} className="relative text-sm">
                <span aria-hidden className="absolute -left-[1.3rem] top-1.5 h-2 w-2 rounded-full border border-line bg-surface" />
                <p className="font-medium text-fg">{h.summary || h.kind}{h.by ? <span className="font-normal text-fg-muted"> · {h.by}</span> : null}</p>
                {h.reason && <p className="text-xs text-fg-muted">{h.reason}</p>}
                <p className="text-[11px] text-fg-subtle">{dateTimeText(h.at, tz)}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function Body({ d, actions, onExtraTime, onCompOffAmount }: { d: DayDetail } & Pick<DayViewProps, 'actions' | 'onExtraTime' | 'onCompOffAmount'>) {
  const day = d.day;
  const lines = policyLines(d);
  const tz = d.timezone;
  const exp = expectation(d);
  const noRecord = !d.punches.some((p) => !p.voided) && !(day && day.firstInAt);
  const work = d.punches.filter((p) => p.kind === 'work');
  const night = d.punches.filter((p) => p.kind === 'night_ot');
  const extras = day ? [
    day.breakMinutes ? `Break ${minutesText(day.breakMinutes)}` : null,
    day.lateMark ? `Late ${minutesText(day.lateMinutes)}` : null,
    day.earlyMark ? `Early exit ${minutesText(day.earlyMinutes)}` : null,
    day.overtimeMinutes ? `Overtime ${minutesText(day.overtimeMinutes)}` : null,
    day.nightOtMinutes ? `Night overtime ${minutesText(day.nightOtMinutes)}` : null,
  ].filter(Boolean) : [];
  const history = d.history.filter((h) => h.kind !== 'evaluate');

  return (
    <div className="space-y-5">
      {(d.holiday || d.leave || d.locked || d.imported || d.nightOtYesterdayMinutes > 0) && (
        <ul className="space-y-1.5 text-sm">
          {d.holiday && <li className="flex items-center gap-2 text-fg"><CalendarDays className="h-4 w-4 shrink-0 text-fg-muted" /> {d.holiday.name}{d.holiday.half ? ' (half day)' : ''}</li>}
          {d.leave && <li className="flex items-center gap-2 text-fg"><CalendarDays className="h-4 w-4 shrink-0 text-fg-muted" /> {leaveText(d.leave)}</li>}
          {d.nightOtYesterdayMinutes > 0 && <NightOtLine d={d} />}
          {d.locked && <li className="flex items-center gap-2 text-fg"><Lock className="h-4 w-4 shrink-0 text-fg-muted" /> Locked for payroll, no changes</li>}
          {d.imported && <li className="flex items-center gap-2 text-fg"><Lock className="h-4 w-4 shrink-0 text-fg-muted" /> Imported as the old system marked it; a change here takes it over</li>}
        </ul>
      )}

      <RegularizationNote d={d} />
      <OverrideNote d={d} />

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1.25fr_0.9fr_0.95fr_0.9fr]">
        <Figure
          label={d.schedule && d.schedule.roster ? 'Rostered shift' : 'Shift'}
          value={exp.value}
          hint={exp.hint}
          valueClassName="text-sm sm:text-base md:text-lg"
        />
        <Figure
          label="Check-in"
          value={day && day.firstInAt ? timeText(day.firstInAt, tz) : '—'}
        />
        <Figure
          label="Check-out"
          value={day && day.lastOutAt ? punchTimeText(day.lastOutAt, d.date, tz) : day && day.openSession ? 'Still in' : '—'}
          valueClassName="text-sm sm:text-base md:text-lg"
        />
        <Figure
          label="Worked"
          value={day ? minutesText(day.workedMinutes) : '—'}
          hint={day && day.expectedMinutes ? `of ${minutesText(day.expectedMinutes)}` : exp.value !== '—' && d.schedule && d.schedule.shift ? `of ${minutesText(d.schedule.shift.expectedMinutes)}` : undefined}
        />
      </div>
      {extras.length > 0 && <p className="-mt-2 text-sm text-fg-muted">{extras.join(' · ')}</p>}

      {noRecord && (
        <p className="rounded-xl border border-line bg-bg-subtle/50 p-3 text-sm text-fg-muted">
          {d.badge.key === 'not_joined' ? 'This was before the employee joined.' : d.badge.key === 'exited' ? 'This was after the employee left.' : d.badge.key === 'absent' ? 'No check-in was recorded on this day, so it counts as absent.' : d.badge.key === 'not_in' ? 'Not checked in yet.' : d.badge.key === 'upcoming' ? '' : 'No check-ins on this day.'}
        </p>
      )}

      {(lines.length > 0 || day?.reviewState === 'pending') && (
        <div className="rounded-xl border border-line bg-bg-subtle/50 p-3">
          <ul className="space-y-1.5 text-xs text-fg sm:text-sm">
            {day?.reviewState === 'pending' && (
              <li className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--tt-warning)]" />
                <span>A check-in or check-out is waiting for review</span>
              </li>
            )}
            {lines.map((l) => (
              <li key={l} className="flex items-start gap-2">
                <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-fg-subtle" />
                <span>{l}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {work.length > 0 && (
        <Section title="Check-ins">
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {work.map((p) => <PunchCard key={p.id} punch={p} workDate={d.date} tz={tz} />)}
          </ol>
        </Section>
      )}

      {night.length > 0 && (
        <Section title="Night overtime">
          <ol className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {night.map((p) => <PunchCard key={p.id} punch={p} workDate={d.date} tz={tz} />)}
          </ol>
        </Section>
      )}

      {d.breaks.length > 0 && (
        <Section title="Breaks">
          <ul className="divide-y divide-line rounded-xl border border-line">
            {d.breaks.map((b) => (
              <li key={b.id} className="flex items-center gap-3 px-3 py-2.5">
                <Coffee aria-hidden className="h-4 w-4 shrink-0 text-fg-muted" />
                <p className="flex-1 text-sm text-fg">Break</p>
                <span className="text-sm tabular-nums text-fg-muted">{timeText(b.startedAt, tz)} – {b.endedAt ? timeText(b.endedAt, tz) : 'ongoing'}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <ExtraTimeSection d={d} onAdjust={onExtraTime} />

      {d.compOff.length > 0 && (
        <Section title="Comp-off earned for this day">
          <CompOffGrantsList grants={d.compOff} title="" defaultExpandedFirst={false} onChangeAmount={onCompOffAmount && d.canOverride ? (g) => onCompOffAmount(d, g) : undefined} />
        </Section>
      )}

      {history.length > 0 && <HistorySection history={history} tz={tz} />}

      {actions && <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">{actions(d)}</div>}
    </div>
  );
}

function Skeletons() {
  return (
    <div className="space-y-5" aria-busy="true">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-[1.25fr_0.9fr_0.95fr_0.9fr]">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}</div>
      <Skeleton className="h-24 rounded-xl" /><Skeleton className="h-56 rounded-xl" />
    </div>
  );
}

/** A day's figures, what the policy decided, every check-in and who changed what; the data comes from the caller. */
export function DayView({ date, data, loading, error, childOpen, onClose, actions, roster, onExtraTime, onCompOffAmount }: DayViewProps) {
  if (!date) return null;
  return (
    <Dialog
      open
      onClose={childOpen ? () => undefined : onClose}
      maxWidthClassName="max-w-3xl"
      title={
        <div className="flex min-w-0 items-center gap-3">
          <Avatar name={data?.employee.name || ' '} photo={data?.employee.photoUrl} size="lg" />
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-fg">{data ? data.employee.name : 'Attendance'}</h2>
            <p className="truncate text-xs text-fg-muted">{data ? [data.employee.code, data.employee.department, data.employee.role].filter(Boolean).join(' · ') : ' '}</p>
            <p className="mt-0.5 flex items-center gap-2 text-xs text-fg-muted">{longDayText(date)}{data && <StatusBadge badge={data.badge} />}</p>
            {roster && roster.length > 0 && <RosteredLine slots={roster} />}
          </div>
        </div>
      }
    >
      {error && <Alert message={error} />}
      {loading && !data ? <Skeletons /> : data ? <Body d={data} actions={actions} onExtraTime={onExtraTime} onCompOffAmount={onCompOffAmount} /> : null}
    </Dialog>
  );
}

/** One employee's day for someone who may look at any employee: with a link to the month and the override. */
export function DayDialog({ employeeId, date, reloadKey, childOpen, onClose, onMonth, onOverride, onCompOff, onPaidLeave, onExtraTime, onCompOffAmount, roster }: Props) {
  const { data, loading, error } = useDay(employeeId, date, reloadKey);
  if (employeeId === null || !date) return null;
  const actions = (d: DayDetail) => (
    <>
      {onMonth && <button type="button" onClick={() => onMonth(d.employee.id, d.date.slice(0, 7))} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-4 text-xs font-semibold text-fg hover:bg-bg-subtle sm:text-sm"><CalendarDays className="h-4 w-4" /> Monthly attendance</button>}
      {d.canGrantPaidLeave && onPaidLeave && (
        <button type="button" onClick={() => onPaidLeave(d)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-4 text-xs font-semibold text-fg hover:bg-bg-subtle sm:text-sm"><TreePalm className="h-4 w-4" /> Grant paid leave</button>
      )}
      {d.canOverride && onCompOff && (
        <button type="button" onClick={() => onCompOff(d)} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-4 text-xs font-semibold text-fg hover:bg-bg-subtle sm:text-sm"><Gift className="h-4 w-4" /> Grant comp-off</button>
      )}
      {d.canOverride && (
        <button type="button" onClick={() => onOverride(d)} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--tt-primary)] px-4 text-xs font-semibold text-[var(--tt-on-primary)] hover:bg-[var(--tt-primary-hover)] sm:text-sm"><PencilLine className="h-4 w-4" /> Override attendance</button>
      )}
    </>
  );
  return <DayView date={date} data={data} loading={loading} error={error} childOpen={childOpen} onClose={onClose} actions={onMonth || data?.canOverride ? actions : undefined} roster={roster} onExtraTime={onExtraTime} onCompOffAmount={onCompOffAmount} />;
}
