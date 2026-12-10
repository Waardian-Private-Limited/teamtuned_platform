import type { BadgeTone, FaceCheckDto, OnlyKey, OverrideStatus } from './detailed.dto';
import type { RosterSlot } from '@/features/my-roster/types/roster.model';

export type { BadgeTone, OnlyKey, OverrideStatus };

export interface Badge {
  key: string;
  label: string;
  tone: BadgeTone;
  note: string | null;
  overridden: boolean;
}

export interface AttendanceRow {
  employeeId: number;
  code: string | null;
  name: string;
  department: string | null;
  role: string | null;
  photoUrl: string | null;
  badge: Badge;
  inAt: string | null;
  outAt: string | null;
  workedMinutes: number;
  site: string | null;
  offSite: boolean;
  locked: boolean;
  nightOtYesterdayMinutes: number;
  month: { payableDays: number; present: number; halfDays: number; absent: number; leaveDays: number; lateMarks: number };
}

export interface AttendanceList {
  date: string;
  today: string;
  timezone: string;
  total: number;
  rows: AttendanceRow[];
}

export interface EmployeeHeader {
  id: number;
  code: string | null;
  name: string;
  department: string | null;
  role: string | null;
  photoUrl: string | null;
  status: string;
  joiningDate: string | null;
  exitDate: string | null;
}

/** Approved leave on a day: which part of the day it covers (null when the server did not say) and whether it is paid. */
export interface Leave {
  code: string;
  name: string;
  units: number;
  isPaid: boolean;
  session: 'full' | 'first_half' | 'second_half' | 'hours' | null;
}

export interface MonthCell {
  date: string;
  day: number;
  weekday: number;
  badge: Badge;
  inAt: string | null;
  outAt: string | null;
  workedMinutes: number;
  payableUnits: number;
  lateMinutes: number;
  overtimeMinutes: number;
  leave: Leave | null;
  /** pending, approved or rejected: where the newest regularization request for the date stands. */
  regularizationStatus: string | null;
  /** The day's published roster slots (empty unless rostered). */
  schedule: RosterSlot[];
}

export interface MonthSummary {
  calendarDays: number;
  totalDays: number;
  cycleDays: number;
  employedDays: number;
  notJoined: boolean;
  joinedMidCycle: boolean;
  basis: string;
  payableDays: number;
  payableDaysBeforeLateDeduction: number;
  lopDays: number;
  lop: { absent: number; halfDay: number; other: number; unpaidLeave: number; sandwich: number; lateDeduction: number };
  present: number;
  halfDays: number;
  absent: number;
  leaveDays: number;
  paidLeaveDays: number;
  unpaidLeaveDays: number;
  holidays: number;
  weekOffs: number;
  late: { marks: number; minutes: number; hours: number };
  early: { marks: number; exitMinutes: number };
  overtime: { minutes: number; hours: number };
  nightOt: { minutes: number; hours: number };
  worked: { minutes: number; hours: number };
  lateDeduction: { enabled: boolean; minutes: number; chargeableMinutes: number; freeMinutes: number; days: number };
  consecutiveAbsence: { days: number; action: string } | null;
}

export interface CompOffApprovalStep {
  index: number;
  name: string;
  status: 'pending' | 'approved' | 'rejected' | 'upcoming';
  assignee: { id: number | null; name: string; code?: string | null } | null;
  actedAt: string | null;
  note: string | null;
}

export interface CompOffApproval {
  requestId: number;
  status: string;
  currentStep: number;
  currentStepName: string | null;
  createdAt: string | null;
  decidedAt: string | null;
  steps: CompOffApprovalStep[];
  events: Array<{
    id: number;
    step: number | null;
    action: string;
    actor: string | null;
    note: string | null;
    at: string | null;
  }>;
}

export interface CompOffGrant {
  id: number;
  dayId?: number | null;
  workDate: string;
  grantKey?: string;
  reason: string;
  category: string | null;
  units: number;
  minutes: number | null;
  kind: 'comp_off' | 'paid';
  state: string;
  expiresOn: string | null;
  description: string;
  source: 'policy' | 'manual';
  /** An approver resized the days earned: from what, to what, who, when and (optionally) why. */
  adjustment: { from: number | null; to: number; by: string | null; at: string | null; note: string | null } | null;
  /** HR granted it by hand: who and why. */
  manual: { by: string | null; note: string | null } | null;
  details?: {
    workDate: string;
    reason: string;
    category?: string | null;
    workedFrom?: string | null;
    workedTo?: string | null;
    durationText?: string | null;
    holidayName?: string | null;
  };
  approval: CompOffApproval | null;
}

/** A leave type or the comp-off balance: one list so everything the employee can take is in one place. */
export interface Balance {
  code: string;
  name: string;
  kind: 'leave' | 'comp_off';
  color: string | null;
  isPaid: boolean | null;
  available: number;
  used: number;
  pending: number;
  /** Absences this month already covered by this balance at payroll, and those still to be. */
  absenceAdjusted: number;
  absencePending: number;
  credited: number;
  period: 'monthly' | 'cycle';
  earned: { units: number; pendingUnits: number; paidMinutes: number } | null;
  grants?: CompOffGrant[];
}

export interface Month {
  employee: EmployeeHeader;
  month: string;
  timezone: string;
  from: string;
  to: string;
  today: string;
  policy: { resolved: boolean; lateDeduction: boolean; sandwich: boolean };
  cells: MonthCell[];
  summary: MonthSummary;
  balances: Balance[];
  compOffGrants?: CompOffGrant[];
  /** The policy times this employee's days by roster: show shifts, the roster list, and months ahead. */
  rosterEnabled: boolean;
}

export interface DayRecord {
  status: string;
  payableUnits: number;
  dayType: string;
  shiftStartAt: string | null;
  shiftEndAt: string | null;
  firstInAt: string | null;
  lastOutAt: string | null;
  openSession: boolean;
  expectedMinutes: number;
  workedMinutes: number;
  breakMinutes: number;
  lateMinutes: number;
  lateBeyondGraceMinutes: number;
  lateExcusedMinutes: number;
  earlyMinutes: number;
  earlyExitMinutes: number;
  overtimeMinutes: number;
  nightOtMinutes: number;
  lateMark: boolean;
  earlyMark: boolean;
  latePenalty: 'half_day' | 'full_day' | null;
  earlyPenalty: 'half_day' | 'full_day' | null;
  lateMarkNumber: number;
  earlyMarkNumber: number;
  flags: string[];
  reviewState: string;
  overridden: boolean;
  locked: boolean;
}

export interface Punch {
  id: number;
  direction: 'in' | 'out';
  kind: 'work' | 'night_ot';
  at: string;
  source: string;
  place: string | null;
  location: string;
  distanceM: number | null;
  lat: number | null;
  lng: number | null;
  accuracyM: number | null;
  hasImage: boolean;
  face: string;
  faceProvider: 'ai' | 'rekognition' | null;
  similarity: number | null;
  faceCheck: FaceCheckDto | null;
  voided: boolean;
  voidReason: string | null;
}

export interface Shift {
  start: string;
  end: string;
  endsNextDay: boolean;
  breakMinutes: number;
  expectedMinutes: number;
}

export interface DaySchedule {
  kind: 'absent' | 'week_off' | 'holiday' | 'leave' | 'unscheduled' | 'working';
  roster: boolean;
  flexible: boolean;
  shift: Shift | null;
}

/** Who changed the day, why and when: a forced status and/or the hours HR set. */
export interface DayOverride {
  status: string | null;
  units: number | null;
  reason: string | null;
  by: string | null;
  at: string | null;
  inTime: string | null;
  outTime: string | null;
}

export interface OverrideForm {
  inTime: string | null;
  outTime: string | null;
  from: 'recorded' | 'shift' | 'empty';
  forcedStatus: string | null;
}

export interface DayDetail {
  employee: EmployeeHeader;
  date: string;
  today: string;
  timezone: string;
  badge: Badge;
  day: DayRecord | null;
  schedule: DaySchedule | null;
  form: OverrideForm;
  holiday: { name: string; half: boolean } | null;
  leave: Leave | null;
  nightOtYesterdayMinutes: number;
  /** Where last night's overtime came from: its own night check-ins, or the previous day's session past the shift. */
  nightOtYesterday: {
    date: string;
    minutes: number;
    level: string;
    source: 'night_ot_session' | 'work_session';
    sessions: Array<{ inAt: string | null; outAt: string | null }>;
    shiftEndAt: string | null;
    window: { start: string; end: string } | null;
  } | null;
  override: DayOverride | null;
  punches: Punch[];
  breaks: Array<{ id: number; startedAt: string; endedAt: string | null }>;
  compOff: CompOffGrant[];
  /** Overtime and night overtime on the day, for the extra-time row and its adjust form; null when not sent. */
  extraTime: { overtime: ExtraTime; nightOt: ExtraTime } | null;
  history: Array<{ id: number; at: string; kind: string; summary: string | null; reason: string | null; by: string | null }>;
  canOverride: boolean;
  canGrantPaidLeave: boolean;
  imported: boolean;
  locked: boolean;
  regularization: {
    id: number;
    status: string;
    kinds: string[];
    submittedAt: string | null;
    reason: string | null;
    requestedInAt: string | null;
    requestedOutAt: string | null;
    rejectionReason: string | null;
    /** The day keeps the old system's status: its approval decided the day. */
    fromOldSystem: boolean;
  } | null;
}

export interface ExtraTime {
  /** The policy tracks it (and, for night overtime, compensates it): only then can HR set it. */
  tracked: boolean;
  payout: 'none' | 'comp_off' | 'paid' | 'employee_choice';
  requiresApproval: boolean;
  /** Minutes the day counts now (HR's figure when set). */
  minutes: number;
  /** Minutes HR set by hand; null when the policy works it out. */
  setByHr: number | null;
}

export interface Change<T> {
  from: T;
  to: T;
  changed: boolean;
}

export interface Impact {
  status: Change<string | null>;
  payableUnits: Change<number>;
  late: { mark: Change<boolean>; minutes: Change<number>; penalty: Change<string | null> };
  early: { mark: Change<boolean>; minutes: Change<number>; penalty: Change<string | null> };
  overtimeMinutes: Change<number>;
  nightOtMinutes: Change<number>;
  compOff: Array<{ key: string; reason: string; kind: 'comp_off' | 'paid'; action: 'new' | 'more' | 'less' | 'removed'; unitsFrom: number; unitsTo: number; minutes: number | null; needsApproval: boolean }>;
  leaveBalanceReturned: boolean;
  leaveFraction: number | null;
  otherDays: Array<{ date: string; status: Change<string | null>; payableUnits: Change<number> }>;
  changed: boolean;
}
