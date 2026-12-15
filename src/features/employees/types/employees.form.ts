import type { ComponentInput, SalaryDriver, SalaryPlan } from '../utils/salary';
import { allocationFromDto, allocationPayload, type AllocationDraft } from '../utils/allocations';
import type { EmployeeDetailDto, Gender, ManagerDto, PaymentMode, ShiftSource, WeekOffConfig } from './employees.dto';
import { orgToday } from '@/lib/datetime';
import { contractMonthsFor } from '../utils/contract';

export interface EmployeeFormState {
  employeeCode: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  phone: string;
  gender: Gender | '';
  dateOfBirth: string;
  subOrganizationId: number | null;
  departmentId: number | null;
  roleId: number | null;
  designation: string;
  reportingManager: ManagerDto | null;
  employmentTypeId: number | null;
  codeTouched: boolean;
  joiningDate: string;
  probationMonths: string;
  noticePeriodDays: string;
  /** Empty means "same as joining date". */
  contractStart: string;
  contractMonths: string;
  contractEnd: string;
  /** Which of months / end date the user typed; the other one is worked out from it. */
  contractBy: 'months' | 'end';
  gradeId: number | null;
  costCentreId: number | null;
  siteIds: number[];
  primarySiteId: number | null;
  /** Empty means the server uses the primary site's state. */
  workState: string;
  policyId: number | null;
  locationAccess: string;
  /** Left out of attendance lists, dashboard and reports. */
  hideInAttendance: boolean;
  /** Not in payroll at all (paid outside the system). */
  hideInPayroll: boolean;
  /** Force into payroll even when status would exclude (e.g. Invited). */
  includeInPayroll: boolean;
  /** Pay the full cycle every run regardless of attendance. */
  fullPayableDays: boolean;
  shiftSource: ShiftSource;
  shiftTemplateId: number | null;
  customShiftStart: string;
  customShiftEnd: string;
  customBreak: string;
  flexibleHours: string;
  /** When editing: the date a shift or weekly-off change applies from ('' = today). Days before it keep the old shift. */
  shiftEffectiveFrom: string;
  weekOffMode: 'policy' | 'custom';
  weekOffConfig: WeekOffConfig | null;
  driver: SalaryDriver;
  componentInputs: Record<number, ComponentInput>;
  debitOverrides: Record<number, boolean>;
  multiCompany: boolean;
  allocations: AllocationDraft[];
  salaryTouched: boolean;
  paymentMode: PaymentMode;
  esicIpNumber: string;
  bankAccountNo: string;
  ifscCode: string;
  bankName: string;
  branchName: string;
  panNumber: string;
  aadhaarNumber: string;
  pfUan: string;
}

export type FormErrors = Partial<Record<string, string>>;

export function emptyForm(): EmployeeFormState {
  return {
    employeeCode: '',
    firstName: '',
    middleName: '',
    lastName: '',
    email: '',
    phone: '',
    gender: '',
    dateOfBirth: '',
    subOrganizationId: null,
    departmentId: null,
    roleId: null,
    designation: '',
    reportingManager: null,
    employmentTypeId: null,
    codeTouched: false,
    joiningDate: orgToday(),
    probationMonths: '',
    noticePeriodDays: '',
    contractStart: '',
    contractMonths: '',
    contractEnd: '',
    contractBy: 'months',
    gradeId: null,
    costCentreId: null,
    siteIds: [],
    primarySiteId: null,
    workState: '',
    policyId: null,
    locationAccess: 'assigned',
    hideInAttendance: false,
    hideInPayroll: false,
    includeInPayroll: false,
    fullPayableDays: false,
    shiftSource: 'policy',
    shiftTemplateId: null,
    customShiftStart: '09:00',
    customShiftEnd: '18:00',
    customBreak: '60',
    flexibleHours: '',
    shiftEffectiveFrom: '',
    weekOffMode: 'policy',
    weekOffConfig: null,
    driver: { source: 'ctc', value: 0 },
    componentInputs: {},
    debitOverrides: {},
    multiCompany: false,
    allocations: [],
    salaryTouched: false,
    paymentMode: 'bank',
    esicIpNumber: '',
    bankAccountNo: '',
    ifscCode: '',
    bankName: '',
    branchName: '',
    panNumber: '',
    aadhaarNumber: '',
    pfUan: '',
  };
}

export function formFromDetail(d: EmployeeDetailDto): EmployeeFormState {
  return {
    ...emptyForm(),
    employeeCode: d.employee_code || '',
    firstName: d.first_name || '',
    middleName: d.middle_name || '',
    lastName: d.last_name || '',
    email: d.email || '',
    phone: d.phone || '',
    gender: d.gender || '',
    dateOfBirth: d.date_of_birth || '',
    subOrganizationId: d.sub_organization_id,
    departmentId: d.department_id,
    roleId: d.role_id,
    designation: d.designation || '',
    reportingManager: d.reporting_manager
      ? { id: d.reporting_manager.id, name: d.reporting_manager.name || '', employee_code: d.reporting_manager.employee_code, designation: null }
      : null,
    employmentTypeId: d.employment_type_id,
    codeTouched: true,
    joiningDate: d.employment_start_date || '',
    probationMonths: d.probation_months !== null ? String(d.probation_months) : '',
    noticePeriodDays: d.notice_period_days !== null ? String(d.notice_period_days) : '',
    contractStart: d.contract_start || '',
    contractMonths: d.contract_start && d.contract_end ? String(contractMonthsFor(d.contract_start, d.contract_end) ?? '') : '',
    contractEnd: d.contract_end || '',
    contractBy: d.contract_end ? 'end' : 'months',
    gradeId: d.grade_id,
    costCentreId: d.cost_centre_id,
    siteIds: d.site_ids,
    primarySiteId: d.primary_site_id,
    workState: d.work_state || '',
    policyId: d.policy_overridden ? d.policy_id : null,
    locationAccess: d.location_access || 'assigned',
    hideInAttendance: !!d.hide_in_attendance,
    hideInPayroll: !!d.hide_in_payroll,
    includeInPayroll: !!d.include_in_payroll,
    fullPayableDays: !!d.full_payable_days,
    shiftSource: d.shift_source || 'policy',
    shiftTemplateId: d.shift_template_id,
    customShiftStart: d.shift_source === 'custom' && d.shift_start ? d.shift_start : '09:00',
    customShiftEnd: d.shift_source === 'custom' && d.shift_end ? d.shift_end : '18:00',
    customBreak: d.shift_break_minutes !== null && d.shift_break_minutes !== undefined ? String(d.shift_break_minutes) : '60',
    flexibleHours: d.shift_source === 'flexible' && d.flexible_hours ? String(d.flexible_hours) : '',
    shiftEffectiveFrom: '',
    weekOffMode: d.week_off_config ? 'custom' : 'policy',
    weekOffConfig: d.week_off_config,
    driver: d.ctc ? { source: 'ctc', value: d.ctc } : { source: 'gross', value: d.monthly_gross || 0 },
    multiCompany: Boolean(d.multi_company_pay),
    allocations: d.multi_company_pay ? (d.salary_allocations || []).map(allocationFromDto) : [],
    paymentMode: d.payment_mode || 'bank',
    esicIpNumber: d.esic_ip_number || '',
    bankAccountNo: d.bank_account_no || '',
    ifscCode: d.ifsc_code || '',
    bankName: d.bank_name || '',
    branchName: d.branch_name || '',
    panNumber: d.pan_number || '',
    aadhaarNumber: d.aadhaar_number || '',
    pfUan: d.pf_uan || '',
  };
}

const blank = (v: string) => (v.trim() === '' ? null : v.trim());
const intOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export function salaryFields(f: EmployeeFormState, plan: SalaryPlan, allocationPlans: SalaryPlan[]): Record<string, unknown> {
  if (f.multiCompany) return { salary_allocations: f.allocations.map((a, i) => allocationPayload(a, allocationPlans[i])) };
  return {
    ctc: plan.gross > 0 ? plan.ctcAnnual : null,
    monthly_gross: plan.gross > 0 ? plan.gross : null,
    salary_breakdown: plan.gross > 0 ? plan.lines.map((l) => ({ component_id: l.componentId, amount: l.amount })) : [],
    debit_ids: plan.debits.filter((d) => d.selected).map((d) => d.rule.id),
  };
}

/** Contract fields for a fixed-term type: whichever of months / end date the user typed is sent. */
function contractFields(f: EmployeeFormState, fixedTerm: boolean) {
  if (!fixedTerm) return { contract_start: null, contract_end: null, contract_months: null };
  return {
    contract_start: f.contractStart || f.joiningDate || null,
    contract_end: f.contractBy === 'end' ? f.contractEnd || null : null,
    contract_months: f.contractBy === 'months' ? intOrNull(f.contractMonths) : null,
  };
}

export function toPayload(f: EmployeeFormState, timingMode: string | null, salary: Record<string, unknown> | null, fixedTerm: boolean) {
  const ownTiming = timingMode === 'fixed_time' || timingMode === 'flexible';
  return {
    employee_code: blank(f.employeeCode),
    first_name: f.firstName.trim(),
    middle_name: blank(f.middleName),
    last_name: f.lastName.trim(),
    email: blank(f.email),
    phone: blank(f.phone),
    gender: f.gender || null,
    date_of_birth: f.dateOfBirth || null,
    sub_organization_id: f.subOrganizationId,
    department_id: f.departmentId,
    role_id: f.roleId,
    designation: blank(f.designation),
    reporting_manager_id: f.reportingManager?.id ?? null,
    employment_type_id: f.employmentTypeId,
    employment_start_date: f.joiningDate || null,
    probation_months: intOrNull(f.probationMonths),
    notice_period_days: intOrNull(f.noticePeriodDays),
    ...contractFields(f, fixedTerm),
    grade_id: f.gradeId,
    cost_centre_id: f.costCentreId,
    site_ids: f.siteIds,
    primary_site_id: f.primarySiteId,
    work_state: f.workState || null,
    policy_id: f.policyId,
    location_access: f.locationAccess,
    hide_in_attendance: f.hideInAttendance,
    hide_in_payroll: f.hideInPayroll,
    include_in_payroll: f.includeInPayroll,
    full_payable_days: f.fullPayableDays,
    shift_source: ownTiming ? f.shiftSource : 'policy',
    shift_template_id: ownTiming && f.shiftSource === 'template' ? f.shiftTemplateId : null,
    shift_start: ownTiming && f.shiftSource === 'custom' ? f.customShiftStart : null,
    shift_end: ownTiming && f.shiftSource === 'custom' ? f.customShiftEnd : null,
    shift_break_minutes: ownTiming && f.shiftSource === 'custom' ? intOrNull(f.customBreak) : null,
    flexible_hours: ownTiming && f.shiftSource === 'flexible' && f.flexibleHours.trim() ? Number(f.flexibleHours) : null,
    week_off_config: timingMode !== 'roster' && f.weekOffMode === 'custom' ? f.weekOffConfig : null,
    shift_effective_from: f.shiftEffectiveFrom || null,
    ...(salary ?? {}),
    payment_mode: f.paymentMode,
    esic_ip_number: blank(f.esicIpNumber),
    bank_account_no: blank(f.bankAccountNo),
    ifsc_code: blank(f.ifscCode),
    bank_name: blank(f.bankName),
    branch_name: blank(f.branchName),
    pan_number: blank(f.panNumber),
    aadhaar_number: blank(f.aadhaarNumber),
    pf_uan: blank(f.pfUan),
  };
}

const TIMING_KEYS = ['shift_source', 'shift_template_id', 'shift_start', 'shift_end', 'shift_break_minutes', 'flexible_hours', 'week_off_config'] as const;

/** Whether the shift or weekly off in `f` differs from `initial` (as they would be saved). */
export function timingChanged(f: EmployeeFormState, initial: EmployeeFormState, timingMode: string | null): boolean {
  const a = toPayload(f, timingMode, null, false) as Record<string, unknown>;
  const b = toPayload(initial, timingMode, null, false) as Record<string, unknown>;
  return TIMING_KEYS.some((k) => JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
}
