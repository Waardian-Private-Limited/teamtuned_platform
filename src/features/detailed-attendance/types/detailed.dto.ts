import type { RosterSlotDto } from '@/features/my-roster/types/roster.dto';

/** Which part of the day a leave covers. */
export type LeaveSession = 'full' | 'first_half' | 'second_half' | 'hours';

export type BadgeTone = 'good' | 'warn' | 'bad' | 'info' | 'muted';

export interface BadgeDto {
  key: string;
  label: string;
  tone: BadgeTone;
  note: string | null;
  overridden: boolean;
}

export interface ListEmployeeDto {
  employee_id: number;
  employee_code: string | null;
  name: string;
  department: string | null;
  role: string | null;
  photo_url?: string | null;
  day: {
    badge: BadgeDto;
    in_at: string | null;
    out_at: string | null;
    worked_minutes: number;
    site: string | null;
    off_site: boolean;
    locked: boolean;
  };
  night_ot_yesterday_minutes: number;
  month: { payable_days: number; present: number; half_days: number; absent: number; leave_days: number; late_marks: number };
}

export interface ListResponseDto {
  date: string;
  today: string;
  timezone: string;
  total: number;
  employees: ListEmployeeDto[];
}

export interface EmployeeHeaderDto {
  id: number;
  code: string | null;
  name: string;
  department: string | null;
  role: string | null;
  photo_url?: string | null;
  status: string;
  joining_date: string | null;
  exit_date: string | null;
}

export interface MonthCellDto {
  date: string;
  weekday: number;
  badge: BadgeDto;
  in_at: string | null;
  out_at: string | null;
  worked_minutes: number;
  payable_units: number;
  late_minutes: number;
  overtime_minutes: number;
  leave: { code: string; name: string; units: number; is_paid: boolean; session?: LeaveSession | null } | null;
  locked: boolean;
  /** Where the newest regularization request for the date stands (self views only carry it). */
  regularization_status?: string | null;
  /** Published roster slots; present only when the policy times days by roster. */
  schedule?: RosterSlotDto[];
}

export interface MonthSummaryDto {
  calendar_days: number;
  total_days?: number;
  cycle_days?: number;
  employed_days?: number;
  not_joined?: boolean;
  joined_mid_cycle?: boolean;
  basis?: string;
  payable_days: number;
  payable_days_before_late_deduction: number;
  lop_days: number;
  lop: { absent: number; half_day: number; other: number; unpaid_leave: number; sandwich: number; late_deduction: number };
  present: number;
  half_days: number;
  absent: number;
  leave_days: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  holidays: number;
  week_offs: number;
  late: { marks: number; minutes: number; hours: number };
  early: { marks: number; exit_minutes: number };
  overtime: { minutes: number; hours: number };
  night_ot: { minutes: number; hours: number };
  worked: { minutes: number; hours: number };
  late_deduction: { enabled: boolean; minutes: number; chargeable_minutes: number; free_minutes: number; days: number };
  consecutive_absence: { days: number; action: string } | null;
}

export interface CompOffApprovalStepDto {
  index: number;
  name: string;
  status: 'pending' | 'approved' | 'rejected' | 'upcoming';
  assignee: { id: number | null; name: string; code?: string | null } | null;
  acted_at?: string | null;
  note?: string | null;
}

export interface CompOffApprovalDto {
  request_id: number;
  status: string;
  current_step: number;
  current_step_name: string | null;
  created_at: string | null;
  decided_at: string | null;
  steps: CompOffApprovalStepDto[];
  events: Array<{
    id: number;
    step: number | null;
    action: string;
    actor: string | null;
    note: string | null;
    at: string | null;
  }>;
}

export interface CompOffGrantDto {
  id: number;
  day_id?: number | null;
  work_date: string;
  grant_key?: string;
  reason: string;
  category?: string | null;
  units: number;
  minutes: number | null;
  kind: 'comp_off' | 'paid';
  state: string;
  expires_on?: string | null;
  description?: string;
  source?: 'policy' | 'manual';
  adjustment?: { from: number | null; to: number; by: string | null; at: string | null; note: string | null } | null;
  manual?: { by: string | null; note: string | null } | null;
  details?: {
    work_date: string;
    reason: string;
    category?: string | null;
    worked_from?: string | null;
    worked_to?: string | null;
    duration_text?: string | null;
    holiday_name?: string | null;
  };
  approval?: CompOffApprovalDto | null;
}

export interface BalanceDto {
  code: string;
  name: string;
  kind: 'leave' | 'comp_off';
  color: string | null;
  is_paid: boolean | null;
  available: number;
  used: number;
  pending: number;
  absence_adjusted?: number;
  absence_pending?: number;
  credited: number;
  cycle: { start: string; end: string } | null;
  period: 'monthly' | 'cycle';
  earned: { units: number; pending_units: number; paid_minutes: number } | null;
  grants?: CompOffGrantDto[];
}

export interface MonthResponseDto {
  employee: EmployeeHeaderDto;
  month: string;
  timezone: string;
  from: string;
  to: string;
  today: string;
  policy: { resolved: boolean; late_deduction: boolean; sandwich: boolean };
  cells: MonthCellDto[];
  summary: MonthSummaryDto;
  balances: BalanceDto[];
  comp_off_grants?: CompOffGrantDto[];
  /** Set when the policy times this employee's days by roster. */
  roster?: { enabled: boolean } | null;
}

export interface DayRecordDto {
  status: string;
  payable_units: number;
  day_type: string;
  shift_start_at: string | null;
  shift_end_at: string | null;
  first_in_at: string | null;
  last_out_at: string | null;
  open_session: boolean;
  expected_minutes: number;
  worked_minutes: number;
  break_minutes: number;
  late_minutes: number;
  late_beyond_grace_minutes: number;
  late_excused_minutes: number;
  early_minutes: number;
  early_exit_minutes: number;
  overtime_minutes: number;
  night_ot_minutes: number;
  late_mark: boolean;
  early_mark: boolean;
  late_penalty: 'half_day' | 'full_day' | null;
  early_penalty: 'half_day' | 'full_day' | null;
  late_mark_number: number;
  early_mark_number: number;
  flags: string[];
  review_state: string;
  overridden: boolean;
  locked: boolean;
}

export interface ShiftDto {
  start: string;
  end: string;
  ends_next_day: boolean;
  break_minutes: number;
  expected_minutes: number;
}

export interface DayDetailDto {
  employee: EmployeeHeaderDto;
  date: string;
  today: string;
  timezone: string;
  badge: BadgeDto;
  day: DayRecordDto | null;
  schedule: { kind: 'absent' | 'week_off' | 'holiday' | 'leave' | 'unscheduled' | 'working'; roster: boolean; flexible: boolean; shift: ShiftDto | null } | null;
  form: { in_time: string | null; out_time: string | null; from: 'recorded' | 'shift' | 'empty'; forced_status: string | null };
  holiday: { name: string; half: boolean } | null;
  leave: { code: string; name: string; units: number; is_paid: boolean; session?: LeaveSession | null } | null;
  night_ot_yesterday_minutes: number;
  night_ot_yesterday?: {
    date: string;
    minutes: number;
    level: string;
    source: 'night_ot_session' | 'work_session';
    sessions: Array<{ in_at: string | null; out_at: string | null }>;
    shift_end_at: string | null;
    window: { start: string; end: string } | null;
  } | null;
  override: { status: string | null; units: number | null; reason: string | null; by: string | null; at: string | null; in_time: string | null; out_time: string | null } | null;
  punches: Array<{
    id: number;
    direction: 'in' | 'out';
    kind: 'work' | 'night_ot';
    at: string;
    source: string;
    place: string | null;
    location: string;
    distance_m: number | null;
    lat: number | null;
    lng: number | null;
    accuracy_m: number | null;
    face: string;
    face_provider?: 'ai' | 'rekognition' | null;
    similarity?: number | null;
    face_check?: FaceCheckDto | null;
    has_image: boolean;
    flags: string[];
    review_state: string;
    voided: boolean;
    void_reason: string | null;
  }>;
  breaks: Array<{ id: number; started_at: string; ended_at: string | null; source: string }>;
  comp_off: CompOffGrantDto[];
  extra_time?: { overtime: ExtraTimeDto; night_ot: ExtraTimeDto } | null;
  history: Array<{ id: number; at: string; kind: string; summary: string | null; reason: string | null; by: string | null }>;
  regularization?: {
    id: number;
    status: string;
    kinds: string[];
    submitted_at: string | null;
    reason?: string | null;
    requested_in_at?: string | null;
    requested_out_at?: string | null;
    rejection_reason?: string | null;
    from_old_system?: boolean;
  } | null;
  can_override: boolean;
  /** HR may grant the day as paid leave (it is not already leave). */
  can_grant_paid_leave?: boolean;
  /** Imported from another system as it wrote it; an HR change takes the lock off. */
  imported?: boolean;
  locked: boolean;
}

/** One kind of extra time on a day: whether the policy tracks it, how it pays, the minutes counted and any HR figure. */
export interface ExtraTimeDto {
  tracked: boolean;
  payout: 'none' | 'comp_off' | 'paid' | 'employee_choice';
  requires_approval: boolean;
  minutes: number;
  set_by_hr: number | null;
}

/** Body of the extra-time preview / save: minutes, null to hand back to the policy, left out to keep. */
export interface ExtraTimeBody {
  overtime_minutes?: number | null;
  night_ot_minutes?: number | null;
}

/** What each face engine said about a punch photo (saved from 2026-11-05; older punches have none). */
export interface FaceEngineDto {
  result: 'match' | 'no_match' | 'error' | 'down' | 'skipped';
  similarity: number | null;
  ms: number | null;
}

export interface FaceCheckDto {
  mode: 'auto' | 'ai' | 'rekognition';
  threshold: number | null;
  decided_by: 'ai' | 'rekognition' | null;
  fallback_reason: 'ai_no_match' | 'ai_error' | 'ai_down' | 'legacy_reference' | null;
  ai: FaceEngineDto | null;
  rekognition: FaceEngineDto | null;
}

interface Pair<T> {
  from: T;
  to: T;
  changed: boolean;
}

export interface ImpactDto {
  status: Pair<string | null>;
  payable_units: Pair<number>;
  worked_minutes: Pair<number>;
  late: { mark: Pair<boolean>; minutes: Pair<number>; penalty: Pair<string | null> };
  early: { mark: Pair<boolean>; minutes: Pair<number>; penalty: Pair<string | null> };
  overtime_minutes: Pair<number>;
  night_ot_minutes: Pair<number>;
  flags_added: string[];
  flags_removed: string[];
  compoff: Array<{ key: string; reason: string; kind: 'comp_off' | 'paid'; action: 'new' | 'more' | 'less' | 'removed'; units_from: number; units_to: number; minutes: number | null; needs_approval: boolean }>;
  leave: { balance_returned: boolean; fraction: number | null };
  other_days: Array<{ date: string; status: Pair<string | null>; payable_units: Pair<number> }>;
  changed: boolean;
}

export interface OverridePreviewDto {
  before: DayRecordDto | null;
  after: DayRecordDto | null;
  impact: ImpactDto;
}

export type OverrideStatus = 'Present' | 'Half-Day' | 'Absent';

export interface OverrideBody {
  in_time: string;
  out_time: string;
  status?: OverrideStatus | null;
  waivers?: { lateMark?: boolean; latePenalty?: boolean; earlyMark?: boolean; earlyPenalty?: boolean } | null;
}

export type OnlyKey = 'present' | 'half_day' | 'absent' | 'leave' | 'late' | 'no_checkout' | 'overridden';

export interface ExportRequest {
  report?: 'daily' | 'monthly' | 'data' | 'missed_checkout';
  month?: string;
  from: string;
  to: string;
  format: 'xlsx' | 'csv' | 'pdf';
  subOrgId?: number | null;
  siteId?: number | null;
  departmentId?: number | null;
  roleId?: number | null;
  employeeIds?: number[];
  only?: OnlyKey[];
  emails?: string[];
}
