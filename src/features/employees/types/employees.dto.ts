import type { LicenseUsageDto } from '@/features/licenses/license';

export type EmployeeStatus = 'Active' | 'Inactive' | 'Invited' | 'Terminated';
export type Gender = 'Male' | 'Female' | 'Other';
export type WeekDay = 'Sun' | 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat';
export type PaymentMode = 'bank' | 'cash' | 'cheque';
export type TimingMode = 'fixed_time' | 'flexible' | 'roster';
export type ShiftSource = 'policy' | 'template' | 'custom' | 'flexible' | 'any_shift';
export type DayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

export interface DayOffConfig {
  offType: string;
  halfDaySession?: string;
  pattern?: string;
  specificWeek1?: boolean;
  specificWeek2?: boolean;
  specificWeek3?: boolean;
  specificWeek4?: boolean;
  specificWeek5?: boolean;
}

export type WeekOffConfig = { weeklyOffMode: string; flexibleDaysPerMonth: number } & Record<DayKey, DayOffConfig>;

export interface SchemaField {
  type: string;
  values?: string[];
  default?: unknown;
  label?: string;
  help?: string;
  min?: number;
  max?: number;
}

export interface EmployeeListItemDto {
  id: number;
  employee_code: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  designation: string | null;
  department_name: string | null;
  role_name: string | null;
  primary_site_name: string | null;
  work_type: string | null;
  joining_date: string | null;
  sub_organization_id: number | null;
  contract_end: string | null;
  status: EmployeeStatus;
  /** Face photo: a short-lived link, or null (initials are shown). */
  photo?: string | null;
}

export interface EmployeeListResponseDto {
  employees: EmployeeListItemDto[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
  counts: Record<'all' | EmployeeStatus, number>;
  /** Organization-wide Active + Invited against the licence limit. */
  license?: LicenseUsageDto;
}

export interface PolicyWeekOffDto {
  day: WeekDay;
  offType: 'full_off' | 'half_off';
  pattern: string;
}

export interface PolicyScheduleDto {
  timingMode: TimingMode;
  shiftStart: string | null;
  shiftEnd: string | null;
  flexibleHours: number | null;
  breakMinutes: number | null;
  weeklyOffMode: 'fixed_days' | 'flexible' | 'roster';
  flexibleDaysPerMonth: number | null;
  rosterOffDaysPerWeek: number | null;
  weekOffs: PolicyWeekOffDto[];
  weekOffConfig: Record<DayKey, DayOffConfig>;
}

export interface PolicyOptionDto {
  id: number;
  name: string;
  code: string | null;
  is_default: 0 | 1;
  sub_organization_id: number | null;
  schedule: PolicyScheduleDto;
}

export interface ShiftTemplateOptionDto {
  id: number;
  name: string;
  start_time: string;
  end_time: string;
  break_minutes: number;
  is_night: 0 | 1;
}

export interface SalaryComponentOptionDto {
  id: number;
  name: string;
  calculation_type: 'flat' | 'percentage' | 'balance';
  is_basic: 0 | 1;
  percentage_value: number | null;
  percentage_basis: 'basic' | 'gross' | 'component';
  basis_component_id: number | null;
  is_system: 0 | 1;
}

export interface DebitRuleOptionDto {
  id: number;
  name: string;
  category: string;
  is_statutory: 0 | 1;
  frequency: string;
  debit_type: string | null;
  fixed_amount: number | null;
  percentage_value: number | null;
  reference_amount: string | null;
  breakdown_item_id: number | null;
  max_cap: number | null;
  config: Record<string, unknown>;
}

export interface TaxThresholdDto {
  financial_year: string;
  regime: string;
  tax_free_up_to: number | null;
}

export interface EmploymentTypeOptionDto {
  id: number;
  name: string;
  code: string;
  is_fixed_term: boolean;
  default_contract_months: number | null;
  default_probation_months: number | null;
  default_notice_days: number | null;
}

export interface CatalogOptionDto {
  id: number;
  name: string;
  code: string;
}

export interface FormOptionsDto {
  sub_organization_id: number | null;
  next_employee_code: string | null;
  code_editable: boolean;
  employment_types: EmploymentTypeOptionDto[];
  grades: CatalogOptionDto[];
  cost_centres: CatalogOptionDto[];
  /** Indian states and union territories, the spelling work state and PT/LWF rules use. */
  states: string[];
  departments: { id: number; name: string }[];
  roles: { id: number; name: string; department_id: number | null }[];
  sites: { id: number; name: string; code: string | null; city: string | null; state: string | null; is_head_office: 0 | 1 }[];
  shift_templates: ShiftTemplateOptionDto[];
  policies: PolicyOptionDto[];
  salary_components: SalaryComponentOptionDto[];
  debit_rules: DebitRuleOptionDto[];
  tax: TaxThresholdDto | null;
  location_access: { value: string; label: string; description: string }[];
  week_off_schema: Record<string, Record<string, SchemaField> | SchemaField>;
}

export interface SalaryAllocationDto {
  sub_organization_id: number | null;
  is_primary: boolean;
  ctc: number | null;
  monthly_gross: number;
  salary_breakdown: { component_id: number; name: string | null; amount: number }[];
  debit_ids: number[];
}

export interface EmployeeDetailDto {
  id: number;
  /** Face photo: a short-lived link, or null. */
  photo?: string | null;
  employee_code: string | null;
  name: string;
  first_name: string;
  middle_name: string | null;
  last_name: string;
  email: string | null;
  phone: string | null;
  gender: Gender | null;
  date_of_birth: string | null;
  sub_organization_id: number | null;
  department_id: number | null;
  role_id: number | null;
  designation: string | null;
  reporting_manager: { id: number; name: string | null; employee_code: string | null } | null;
  work_type: string | null;
  employment_type_id: number | null;
  employment_start_date: string | null;
  probation_months: number | null;
  notice_period_days: number | null;
  confirmation_date: string | null;
  exit_date: string | null;
  /** Latest attendance punch (UTC instant), null when they never punched. */
  last_punch?: LastPunchDto | null;
  contract_start: string | null;
  contract_end: string | null;
  work_state: string | null;
  grade_id: number | null;
  grade_name: string | null;
  cost_centre_id: number | null;
  cost_centre_name: string | null;
  site_ids: number[];
  primary_site_id: number | null;
  sites: { id: number; name: string; is_primary: 0 | 1 }[];
  policy_id: number | null;
  policy_overridden: 0 | 1;
  shift_template_id: number | null;
  shift_source: ShiftSource;
  shift_start: string | null;
  shift_end: string | null;
  shift_break_minutes: number | null;
  flexible_hours?: number | null;
  week_off_config: WeekOffConfig | null;
  location_access: string;
  hide_in_attendance?: boolean;
  hide_in_payroll?: boolean;
  include_in_payroll?: boolean;
  full_payable_days?: boolean;
  ctc: number | null;
  monthly_gross: number | null;
  salary_breakdown: { component_id: number; name: string; amount: number }[];
  debit_ids: number[];
  salary_allocations?: SalaryAllocationDto[];
  multi_company_pay?: boolean;
  salary_locked_month?: string | null;
  /** Revisions not applied yet (draft, waiting for approval, approved for a later date); filled when salary is locked. */
  salary_open_revisions?: { id: number; revision_type: string; status: 'draft' | 'pending' | 'approved'; effective_from: string; switch_on: string | null; new_ctc: number | null; new_gross: number | null; pay_arrears: boolean }[];
  payment_mode: PaymentMode;
  esic_ip_number: string | null;
  bank_account_no: string | null;
  ifsc_code: string | null;
  bank_name: string | null;
  branch_name: string | null;
  pan_number: string | null;
  aadhaar_number: string | null;
  pf_uan: string | null;
  status: EmployeeStatus | 'Deleted';
}

export interface ManagerDto {
  id: number;
  name: string;
  employee_code: string | null;
  designation: string | null;
}

export interface IfscDto {
  ifsc: string;
  bank: string | null;
  branch: string | null;
  city: string | null;
  state: string | null;
}

export interface PolicyPreviewDto {
  policy_id: number | null;
  source: string | null;
}

export interface HistoryChangeDto {
  field: string;
  label: string;
  from: string | number | null;
  to: string | number | null;
}

export interface JobEventDto {
  id: number;
  event_type: string;
  effective_date: string;
  changes: HistoryChangeDto[];
  source: string;
  source_id: number | null;
  reason: string | null;
  by: string | null;
  at: string;
}

export interface AuditEntryDto {
  id: number;
  action: string;
  changes: HistoryChangeDto[];
  by: string | null;
  ip: string | null;
  at: string;
}

export interface HistoryPageDto<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
}

/** An employee's latest attendance punch (UTC instant). */
export interface LastPunchDto { at: string; work_date: string; direction: 'in' | 'out'; kind: string; site: string | null }

/** Job history pages also say when the employee last punched (null = never), whatever their status. */
export interface JobHistoryPageDto extends HistoryPageDto<JobEventDto> { last_punch?: LastPunchDto | null }

export type ContractTermKind = 'initial' | 'renewal' | 'change';

export interface ContractTermDto {
  id: number;
  start_date: string;
  end_date: string;
  kind: ContractTermKind;
  reason: string | null;
  created_by_name: string | null;
  created_at: string;
}

export interface ContractRenewalDto {
  contract_start: string;
  contract_end: string;
  renewal: { start: string; end: string };
}

/** The 409 a create/update returns when another employee already holds the PAN or UAN. */
export interface IdentityDuplicateDto {
  code: 'IDENTITY_DUPLICATE';
  field: 'pan_number' | 'pf_uan';
  /** Set when the matching person is a former (terminated) employee: the UI offers Rehire instead of a second record. */
  rehire_candidate_employee_id?: number | null;
  matches: { id: number; employee_code: string | null; name: string; status: string; rehire_candidate?: boolean }[];
  confirm: 'confirm_duplicate_identity';
}
