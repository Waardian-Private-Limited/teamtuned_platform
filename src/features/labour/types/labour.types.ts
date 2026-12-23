export interface Paged<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
}

export type SkillLevel = 'unskilled' | 'semi_skilled' | 'skilled' | 'specialised';

export interface Subcategory { id: number; name: string; skillLevel: SkillLevel; isActive: boolean }
export interface Category { id: number; name: string; code: string | null; isActive: boolean; subcategories: Subcategory[] }

export interface Address { line1: string; line2: string; city: string; state: string; pincode: string }

export type FaceStatus = 'none' | 'pending' | 'enrolled' | 'failed';

/**
 * A labour clock (organization default, or a site's own): punches before the cutoff close the previous day only while it
 * is open; day rate standardStart-standardEnd (earlier time of the day too), overtime until overtimeEnd (null = none),
 * night from then until the next cutoff.
 */
export interface LabourTimings { attendanceCutoff: string; standardStart: string; standardEnd: string; overtimeEnd: string | null }

export interface SiteTimingsRow { siteId: number; siteName: string; override: LabourTimings | null; effective: LabourTimings & { summary: string } }
export interface SiteTimingsResponse { default: LabourTimings & { summary: string }; sites: SiteTimingsRow[] }

export interface LabourSettings extends Partial<LabourTimings> {
  /** Older settings: the standard start (kept for machines). */
  dayStartsAt: string;
  standardHours: number;
  duplicatePunchSeconds: number;
  advancedOnboarding: boolean;
  /** Labourers sign in to the mobile app with their mobile number to see their own attendance (organization-wide). */
  labourerAppLogin?: boolean;
  regularization: {
    enabled: boolean;
    allowMarkOut: boolean;
    allowAddAttendance: boolean;
    allowAdjustTimes: boolean;
    allowRemovePunch: boolean;
    /** Gates `set_hajri` (default true). */
    allowSetHajri?: boolean;
    maxBackDays: number;
    /** Approval before a correction applies, in order. None covering an action = that action is direct. */
    approvalLevels?: RegApprovalLevel[];
    /** Org admins, HR mode and labour admins still correct directly (default true). */
    adminsDirect?: boolean;
  };
  /** Hours worked -> day units; a day gets the units of the last slab whose minHours it reaches. */
  hajri?: { slabs: HajriSlab[] };
  /** Paid break, dated: each change applies from its date until the next. */
  breakPay?: BreakPayVersion[];
  /** Full-day pay on week off days, dated like breakPay. */
  weekOffPay?: WeekOffPayVersion[];
  /** Punch grace (first IN back / last OUT forward to the hour or a set time), dated like breakPay. */
  punchGrace?: PunchGraceVersion[];
}
/** Out and back in inside start-end (+- grace) is paid, at most the break length. `enabled: false` = no paid break from that date. */
export interface BreakPayVersion { effectiveFrom: string; enabled: boolean; start?: string; end?: string; graceMinutes?: number }
export type WeekOffCondition = 'hours' | 'minutes' | 'time';
/** days: 0 = Sunday ... 6 = Saturday. hours/minutes: minWorked in that unit; time: in by start + grace, out at end - grace or later. */
export interface WeekOffPayVersion {
  effectiveFrom: string;
  enabled: boolean;
  days?: number[];
  condition?: WeekOffCondition;
  minWorked?: number;
  start?: string;
  end?: string;
  graceMinutes?: number;
  /** Hours x day rate paid for the full day of hourly labour (hajri labour gets 1 hajri). */
  fullDayHours?: number;
}
export type GraceHours = 'all' | 'specific';
/** forward: OUT within the grace before the hour / an OUT time moves forward. halfHour: OUT within the grace after :00 / :30 moves back, later forward to the next :00 / :30. */
export type GraceOutMode = 'forward' | 'halfHour';
/**
 * all: an IN up to inGraceMinutes after any full hour moves back to it; the OUT follows outMode.
 * specific: only to inTimes / outTimes (outTimes only with outMode forward). 0 = that side off. Pay only; punches stay as recorded.
 */
export interface PunchGraceVersion {
  effectiveFrom: string;
  enabled: boolean;
  hours?: GraceHours;
  inGraceMinutes?: number;
  outGraceMinutes?: number;
  outMode?: GraceOutMode;
  inTimes?: string[];
  outTimes?: string[];
}
/** A site's own paid break / week off pay / punch grace choice (null lists = the common rules from settings). */
export interface SitePayRules {
  payBreak: boolean;
  payWeekOff: boolean;
  payGrace: boolean;
  breakPay: BreakPayVersion[] | null;
  weekOffPay: WeekOffPayVersion[] | null;
  punchGrace: PunchGraceVersion[] | null;
}
export interface SitePayRulesRow {
  siteId: number;
  siteName: string;
  override: SitePayRules | null;
  effective: {
    payBreak: boolean; payWeekOff: boolean; payGrace: boolean; breakOwn: boolean; weekOffOwn: boolean; graceOwn: boolean;
    breakPay: BreakPayVersion[]; weekOffPay: WeekOffPayVersion[]; punchGrace: PunchGraceVersion[];
  };
}
export interface SitePayRulesResponse { default: { breakPay: BreakPayVersion[]; weekOffPay: WeekOffPayVersion[]; punchGrace: PunchGraceVersion[] }; sites: SitePayRulesRow[] }
export interface HajriSlab { minHours: number; units: number }
export type PayBasis = 'hourly' | 'hajri' | 'measurement';
export interface SettingsResponse {
  settings: LabourSettings; subOrganizationId: number | null; overrides: number[]; timezone?: string;
  /** For the approval levels editor: active roles, and names of the people the levels name. */
  approvalOptions?: { roles: Array<{ id: number; name: string }>; people: Array<{ id: number; name: string; code: string | null }> };
}

/** Corrections an approval level can cover. */
export type RegApprovalAction = 'mark_out' | 'add_attendance' | 'adjust_times' | 'remove_punch' | 'set_hajri';
export type RegApprovalWho = 'reporting_manager' | 'site_incharge' | 'site_role' | 'people';
export interface RegApprovalLevel {
  name: string;
  who: RegApprovalWho;
  employeeIds: number[];
  roleId: number | null;
  /** [] = every correction. */
  actions: RegApprovalAction[];
  allMustApprove: boolean;
}

/** A correction sent for approval (GET /regularizations/requests). */
export interface RegularizationRequest {
  id: number;
  labourerId: number;
  code: string;
  name: string;
  siteName: string | null;
  contractorName: string | null;
  workDate: string;
  action: RegApprovalAction;
  change: { inTime?: string | null; outTime?: string | null; punchId?: number | null; hajri?: number | null };
  reason: string;
  status: 'pending' | 'approved' | 'rejected' | 'withdrawn' | 'cancelled';
  requestedBy: number;
  isMine: boolean;
  requestedByName: string | null;
  requestedAt: string;
  decidedByName: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  approvalId: number | null;
  /** The level it waits on (pending only). */
  level: { index: number; of: number; name: string } | null;
}

/** POST /regularizations: applied now (`day`), or sent for approval (`pending`). */
export interface RegularizeResult { ok: boolean; pending?: boolean; correctionId?: number; approvalId?: number; day?: unknown }

export interface ContractorRate {
  id?: number;
  siteId: number | null;
  categoryId: number | null;
  subcategoryId: number | null;
  /** `hourly` for every row before migration 146. */
  payBasis?: PayBasis;
  dayRate: number;
  nightRate: number;
  overtimeRate: number;
  /** Money for one hajri (one day unit). */
  hajriRate?: number;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  note?: string | null;
  createdBy?: string | number | null;
  createdAt?: string;
}

export interface ContractorDocument {
  id: number;
  docType: string;
  title?: string | null;
  expiryOn?: string | null;
  fileName?: string | null;
  createdAt?: string;
}

export interface Contractor {
  id: number;
  code: string | null;
  legalName: string;
  tradeName: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  address: Partial<Address> | null;
  gstin: string | null;
  pan: string | null;
  clraLicenceNo: string | null;
  clraValidFrom: string | null;
  clraValidTo: string | null;
  clraMaxWorkers: number | null;
  pfCode: string | null;
  esicCode: string | null;
  bocwRegNo: string | null;
  notes: string | null;
  status: 'active' | 'inactive' | 'merged';
  labourCount: number;
  /** Mobile app login on. One switch per mobile number: every contractor with this number shares it. */
  appAccess?: boolean;
  siteIds?: number[];
  /** The trades it supplies; empty = every trade. */
  trades?: ContractorTrade[];
  rates?: ContractorRate[];
  documents?: ContractorDocument[];
}

/** Bulk app login switch: contractors left unchanged and why. */
export interface ContractorAppAccessResult {
  updated: number;
  skipped: Array<{ id: number; code: string | null; reason: 'no_phone' | 'inactive' | 'merged' | 'not_found' }>;
}

/** A trade a contractor supplies; `subcategoryId` null = the whole category. */
export interface ContractorTrade { categoryId: number; subcategoryId: number | null }

export interface MergePreview {
  source: { id: number; legalName?: string; name?: string } | number | string;
  target: { id: number; legalName?: string; name?: string } | number | string;
  rateMode: string;
  labourers: number;
  labourDays: number;
  documents: number;
  ratesCopied: number;
  ratesReplaced: number;
  ratesDropped: number;
}

export interface Labourer {
  id: number;
  code: string;
  contractorId: number | null;
  contractorName: string | null;
  siteId: number | null;
  siteName: string | null;
  categoryId: number | null;
  categoryName: string | null;
  subcategoryId: number | null;
  subcategoryName: string | null;
  firstName: string;
  lastName: string | null;
  guardianName: string | null;
  gender: string | null;
  dob: string | null;
  phone: string | null;
  emergencyPhone: string | null;
  aadhaarLast4: string | null;
  addresses: { present?: Partial<Address> | null; permanent?: Partial<Address> | null } | null;
  workStartDate: string | null;
  status: 'active' | 'inactive' | 'left';
  faceStatus: FaceStatus;
  needsReregistration: boolean;
  packId: number | null;
  /** Details the forms of the labourer's site still print blank; null when the site follows no pack. */
  complianceGapCount?: number | null;
  /** Some active site machine has not taken this labourer's latest change yet (list only). */
  machinePending?: boolean;
  /** The registered face as a short-lived link (the list's avatar). */
  photoUrl?: string | null;
}

/** Whether one site machine has taken a labourer's latest change. */
export interface MachineSyncState { id: number; name: string; siteId: number; siteName: string | null; online: boolean; lastSeenAt: string | null; state: 'synced' | 'pending' | 'failed' }

/** What a site's forms still need from a labourer (detail page, and the reply to an edit that moved them to another site). */
export interface ComplianceGaps { pack: { id: number; name: string; clientLabel: string | null }; missing: Array<{ key: string; label: string; section: string | null }> }

export interface LabourerDocument {
  id: number;
  docType: string;
  side?: string | null;
  number?: string | null;
  expiryOn?: string | null;
  createdAt?: string;
}

export interface LabourerDetail extends Labourer {
  aadhaarMasked?: string | null;
  profile: Record<string, string>;
  complianceGaps?: ComplianceGaps | null;
  machineSync?: { waitingForFace: boolean; machines: MachineSyncState[] };
  /** True when the viewer lacks Manage labour / Compliance: `profile` comes back empty. */
  profileHidden?: boolean;
  documents: LabourerDocument[];
  photoUrl: string | null;
  face?: { provider?: string | null; attempts?: number; lastError?: string | null; enrolledAt?: string | null } | null;
  /** The open personal rate, or null (the contractor rate applies). */
  personalRate?: PersonalRate | null;
}

export interface LabourerBody {
  contractorId: number;
  siteId: number;
  firstName: string;
  /** On edit, null clears an optional field; undefined leaves it unchanged. */
  lastName?: string | null;
  guardianName?: string | null;
  gender?: string | null;
  dob?: string | null;
  phone?: string | null;
  emergencyPhone?: string | null;
  aadhaar?: string;
  addresses?: { present?: Partial<Address>; permanent?: Partial<Address> } | null;
  workStartDate?: string;
  categoryId?: number | null;
  subcategoryId?: number | null;
  /** Ignored by the server: it uses the pack of the chosen site. */
  packId?: number | null;
  profile?: Record<string, string>;
  /** Edit only, with a site / contractor / category change: also re-tag attendance days from this date (YYYY-MM-DD). */
  moveFrom?: string;
  moveReason?: string;
}

export interface DashboardRow { id?: number | null; name?: string | null; registered?: number; present?: number; inside?: number; completed?: number; workedMinutes?: number }
export interface Dashboard {
  date: string;
  registered: number;
  present: number;
  inside: number;
  completed: number;
  workedMinutes: number;
  byContractor: DashboardRow[];
  byCategory: DashboardRow[];
}

export type DayStatus = 'present' | 'incomplete' | 'regularized';
export interface AttendanceDay {
  id: number;
  labourerId: number;
  code: string;
  name: string;
  workDate: string;
  siteId: number | null;
  siteName: string | null;
  contractorId: number | null;
  contractorName: string | null;
  firstIn: string | null;
  lastOut: string | null;
  workedMinutes: number;
  punchCount: number;
  status: DayStatus;
  categoryId?: number | null;
  subcategoryId?: number | null;
  /** The rate in effect that day; null = no rate. */
  payBasis?: PayBasis | null;
  /** Day units (override, else the slab for workedMinutes); shown when payBasis is hajri. */
  hajri?: number | null;
  hajriOverridden?: boolean;
  /** Open-days queue: a correction for this day waits for approval. */
  pendingApproval?: boolean;
}

export interface Punch {
  id: number;
  type: 'in' | 'out';
  punchedAt: string;
  source: string | null;
  matchScore: number | null;
  livenessScore: number | null;
  clockTrusted: boolean | null;
  hasImage: boolean;
  /** Presigned (5-minute) link to the punch photo; only when hasImage. */
  imageUrl?: string | null;
  deviceId: number | null;
}

export type RegAction = 'mark_out' | 'add_attendance' | 'adjust_times';
/** What the audit log can hold: the time corrections, a removed punch, and a labourer moved with past days. */
export type RegLogAction = RegAction | 'remove_punch' | 'move' | 'set_hajri';
export interface RemovedPunch { id: number; type: 'in' | 'out'; punchedAt: string; source: string | null; deviceId: number | null; matchScore: number | null }
export interface RegularizationLog {
  id: number;
  labourerId: number;
  code: string;
  name: string;
  workDate: string;
  action: RegLogAction;
  /** remove_punch: `before.removedPunch`; move: `{siteId, contractorId, categoryId, subcategoryId}` (after adds `days`); set_hajri: `{workedMinutes, hajriOverride, hajri}`. */
  before: unknown;
  after: unknown;
  reason: string;
  /** The day's site and contractor (the labourer's own when the day is gone). */
  siteId?: number | null;
  siteName?: string | null;
  contractorName?: string | null;
  /** User id and name of whoever made the change; doneAt = when (UTC). */
  doneBy: string | number | null;
  doneByName?: string | null;
  doneAt: string;
}

export interface DeviceMetrics {
  tempC: number | null;
  cpu: number | null;
  mem: number | null;
  disk: number | null;
  outboxPending: number | null;
  galleryCursor: number | null;
  galleryCount: number | null;
  clockOffsetMs: number | null;
  aiMode: 'local' | 'server' | null;
  at: string | null;
}
export interface Device {
  id: number;
  siteId: number | null;
  siteName: string | null;
  uid: string;
  name: string | null;
  appVersion: string | null;
  hardware: string | null;
  status: string;
  /** When the machine was revoked (null while active). */
  revokedAt?: string | null;
  lastSeenAt: string | null;
  online: boolean;
  metrics: DeviceMetrics | null;
  gallerySeq: number | null;
  galleryFailures: number;
  /** Labour changes this machine has not pulled yet (list only). */
  pendingChanges?: number;
}
export interface GalleryFailure { labourerId: number; code: string; name: string; error: string; attempts: number; updatedAt: string }
export interface DeviceDetail extends Omit<Device, 'galleryFailures'> {
  metrics24: Array<{ hour: string; beats: number; tempMin: number | null; tempMax: number | null; tempAvg: number | null; cpuAvg: number | null }>;
  galleryFailures: GalleryFailure[];
}
export interface DeviceEvent {
  id: number;
  deviceId: number;
  deviceName: string | null;
  type: string;
  severity: string;
  message: string;
  data: unknown;
  hasImage?: boolean;
  /** Presigned (5-minute) link to the event snapshot (e.g. a spoof attempt). */
  imageUrl?: string | null;
  createdAt: string;
}

/** fullRate + part: a monthly charge pro-rated because the period covers only `part.days` of a `part.of`-day month. */
export interface BillingLine { meter: string; label: string; unit: string; quantity: number; rate: number; amount: number; fullRate?: number; part?: { days: number; of: number } }
export interface BillingWindow {
  from: string;
  to: string;
  planVersion: number | null;
  quantities: Record<string, number>;
  lines: BillingLine[];
  subtotal: number;
  gst: number;
  total: number;
}
export interface BillingUsage {
  /** Set when a whole month was asked for; null for a from/to period. */
  month: string | null;
  start: string;
  end: string;
  noPlan: boolean;
  /** Period totals whatever the plan charges for: new_labour, labour_day, licence, active_labour, device. */
  quantities?: Record<string, number>;
  /** Invoices that already cover some of these days (imported legacy ones too). */
  invoices?: Invoice[];
  windows: BillingWindow[];
  subtotal: number;
  gst: number;
  total: number;
  outstanding: { invoiced: number; adjustments: number; total: number };
}

/** Invoice and plan payloads are only partly described by the contract, so every field is optional. */
export interface Invoice {
  id: number;
  number?: string | null;
  invoiceNo?: string | null;
  month?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  status?: string;
  subtotal?: number;
  gst?: number;
  total?: number;
  issuedAt?: string | null;
  paidAt?: string | null;
  paymentRef?: string | null;
  /** Brought over from the old labour system. */
  imported?: boolean;
  lines?: BillingLine[];
  windows?: BillingWindow[];
}
export interface PlanVersion {
  id?: number;
  version?: number;
  effectiveFrom: string;
  components?: Array<{ meter: string; rate: number }>;
  gstPercent?: number;
  minMonthly?: number;
  note?: string | null;
  createdBy?: string | number | null;
  createdAt?: string;
  changes?: Array<{ meter: string; from: number | null; to: number | null }>;
}
export interface Adjustment { id?: number; amount: number; kind: 'opening' | 'credit' | 'debit'; reason: string; createdAt?: string; createdBy?: string | number | null }

export type PackFieldType = 'text' | 'textarea' | 'number' | 'date' | 'select' | 'combo' | 'checkbox' | 'phone' | 'employee';
/** An employee that can be picked as "induction given by" (`GET /officers`). */
export interface Officer { id: number; name: string; code: string | null; hasSignature: boolean }
/** `section` groups the field under a heading in the onboarding wizard ("Bank & EPF", "Medical findings" ...). */
export interface CompliancePackField { key: string; label: string; type: PackFieldType; required: boolean; options: string[]; section?: string }
/** What the labour wizard needs from `GET /compliance/pack-for-site`. */
export interface CompliancePack { id: number; name: string; clientLabel?: string | null; fields: CompliancePackField[] }
export interface PackSummary { id: number; name: string; clientLabel?: string | null; isActive?: boolean; updatedAt?: string | null }
/** `GET /compliance/packs` returns every pack in this full shape (counts are the array lengths). */
export interface PackDetail extends PackSummary { fields: CompliancePackField[]; templateIds: number[]; siteIds: number[] }

export interface CompliancePreset { key: string; label: string; description: string; forms: string[]; installed: boolean }
export interface TemplateSummary { id: number; name: string; clientLabel: string | null; isActive: boolean; updatedAt: string | null }
export type FormBlock = { id?: string; type: string } & Record<string, unknown>;
export interface FormTemplate { id?: number; name: string; clientLabel: string | null; isActive?: boolean; page: { margin: number; fontSize: number }; blocks: FormBlock[] }
export interface FormCatalogue { fields: Array<{ key: string; label: string }>; sample: Record<string, string>; blockTypes: string[]; packFieldTypes: string[] }

// ---- labour pay (migration 146) ----------------------------------------------------------------------------------------

export interface PersonalRate {
  id: number;
  labourerId: number;
  payBasis: PayBasis;
  dayRate: number;
  nightRate: number;
  overtimeRate: number;
  hajriRate: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
  createdBy?: string | number | null;
  createdAt?: string;
}
export interface PersonalRatesResponse { rates: PersonalRate[]; current: PersonalRate | null }
export interface PersonalRateBody { effectiveFrom?: string; payBasis: PayBasis; dayRate?: number; nightRate?: number; overtimeRate?: number; hajriRate?: number; note?: string }

/** A resolved rate (GET /pay/suggest). */
export interface PayRate {
  source: 'contractor' | 'personal';
  payBasis: PayBasis;
  dayRate: number;
  nightRate: number;
  overtimeRate: number;
  hajriRate: number;
  rateId: number | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  scope: { siteId: number | null; categoryId: number | null; subcategoryId: number | null } | null;
}
export interface PaySuggestion {
  date: string;
  contractorId: number | null;
  siteId: number | null;
  categoryId: number | null;
  subcategoryId: number | null;
  labourerId: number | null;
  contractorRate: PayRate | null;
  personalRate: PayRate | null;
  effective: PayRate | null;
  hajriSlabs: HajriSlab[];
}

export interface WorkItem {
  id: number;
  name: string;
  unit: string;
  categoryId: number | null;
  categoryName: string | null;
  defaultRate: number;
  isLumpSum: boolean;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}
export interface WorkItemOverride {
  id: number;
  workItemId: number;
  siteId: number | null;
  contractorId: number | null;
  labourerId: number | null;
  rate: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
  createdBy?: string | number | null;
  createdAt?: string;
}
export interface WorkItemDetail extends WorkItem { rates: WorkItemOverride[] }
export interface WorkItemBody { name?: string; unit?: string; categoryId?: number | null; defaultRate?: number; isLumpSum?: boolean; isActive?: boolean }
export type RateSource = 'labourer' | 'contractor_site' | 'contractor' | 'site' | 'any' | 'default';
export interface WorkItemRate {
  workItemId: number;
  unit: string;
  isLumpSum: boolean;
  date: string;
  siteId: number | null;
  contractorId: number | null;
  labourerId: number | null;
  rate: number;
  source: RateSource;
  overrideId: number | null;
  effectiveFrom: string | null;
  effectiveTo: string | null;
}

export type MeasurementStatus = 'draft' | 'submitted' | 'approved' | 'rejected';
export interface Measurement {
  id: number;
  siteId: number;
  siteName: string | null;
  contractorId: number;
  contractorName: string | null;
  labourerId: number | null;
  labourerCode: string | null;
  labourerName: string | null;
  workItemId: number;
  workItemName: string | null;
  isLumpSum: boolean;
  workDate: string;
  quantity: number;
  unit: string;
  rate: number;
  rateOverridden: boolean;
  rateReason: string | null;
  amount: number;
  description: string | null;
  adjustsId: number | null;
  adjustReason: string | null;
  status: MeasurementStatus;
  hasAttachment: boolean;
  attachment: { name: string; contentType: string; sizeBytes: number } | null;
  enteredBy: number | string | null;
  enteredByName: string | null;
  submittedAt: string | null;
  approvedBy: number | string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  rejectReason: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface MeasurementDetail extends Measurement { adjustments: Measurement[]; net: { quantity: number; amount: number } | null }
export type MeasurementTotals = Record<MeasurementStatus, { count: number; amount: number }>;
export interface MeasurementPage extends Paged<Measurement> { totals?: MeasurementTotals }
export interface MeasurementBody {
  workItemId?: number;
  workDate?: string;
  siteId?: number | null;
  contractorId?: number | null;
  labourerId?: number | null;
  quantity?: number;
  rate?: number;
  rateReason?: string;
  amount?: number;
  description?: string | null;
  submit?: boolean;
  /** Correction of an approved entry. */
  adjustsId?: number;
  adjustReason?: string;
}
export interface BulkApproveResult { approved: number[]; skipped: Array<{ id: number; reason: 'approved' | 'rejected' | 'not_found' | string }> }

export interface PayableTotals {
  days: number;
  minutes: number;
  noRateDays: number;
  hourlyAmount: number;
  hajriUnits: number;
  hajriAmount: number;
  measurementAmount: number;
  measurementEntries: number;
  total: number;
}
export interface PayableLine extends PayableTotals {
  labourerId: number | null;
  code: string | null;
  name: string;
  siteId: number | null;
  siteName: string | null;
  payBasis: PayBasis | 'mixed' | null;
}
export interface PayableContractor { contractorId: number; contractorName: string; totals: PayableTotals & { labourers: number }; lines: PayableLine[] }
export interface PayableSite { siteId: number; siteName: string; totals: PayableTotals }
export interface Payable {
  from: string;
  to: string;
  siteId: number | null;
  contractorId: number | null;
  generatedAt: string;
  totals: PayableTotals & { labourers: number; contractors: number };
  contractors: PayableContractor[];
  sites: PayableSite[];
}

/** Why a machine refused a punch (labour_device_events type punch_rejected). */
export type RejectReason = 'other_site' | 'labour_inactive' | 'contractor_inactive' | 'not_recognized' | 'face_mismatch';
/** A refused machine punch: who, where, why, with the photo (org admins). siteGuessed: backfilled, site read from the face server. */
/** One visit: tries of one person, reason and site close together (newest try's details; `firstAt` and `tries` cover all). */
export interface RejectedPunch {
  id: number;
  at: string;
  firstAt: string;
  tries: number;
  reason: RejectReason | null;
  message: string;
  siteGuessed: boolean;
  source: string;
  site: { id: number | null; name: string | null };
  deviceName: string | null;
  labourer: {
    id: number; code: string; name: string; phone: string | null; status: string;
    registeredSite: string | null; contractorName: string | null; contractorStatus: string | null;
  } | null;
  imageUrl: string | null;
}
/** Our AI server vs AWS on one real punch (recorded while labour matching runs on AWS). */
export type FaceComparisonOutcome = 'disagree' | 'different_person' | 'aws_only' | 'ai_only' | 'agree' | 'unjudged' | 'all';
export interface FaceComparisonPerson { id: number; code: string; name: string }
export interface FaceComparisonRow {
  id: number;
  at: string;
  /** identify: the server was asked who it is; confirm: the machine named a labourer (machine). */
  kind: 'identify' | 'confirm';
  site: { id: number | null; name: string | null };
  deviceName: string | null;
  machine: FaceComparisonPerson | null;
  aws: { verdict: 'match' | 'no_match' | 'error'; similarity: number | null; labourer: FaceComparisonPerson | null };
  ai: { status: string; confidence: number | null; similarity: number | null; labourer: FaceComparisonPerson | null };
  agree: boolean | null;
  punchId: number | null;
  imageUrl: string | null;
}
export interface FaceComparisonPage extends Paged<FaceComparisonRow> {
  mode: 'aws' | 'ai' | 'both';
  from: string;
  to: string;
  outcome: FaceComparisonOutcome;
  summary: { total: number; judged: number; agreed: number; bothSame: number; bothNone: number; awsOnly: number; differentPerson: number; aiOnly: number; aiMs: number | null };
  sites: Array<{ siteId: number | null; siteName: string | null; judged: number; agreed: number }>;
}
export interface RejectedPunchPage extends Paged<RejectedPunch> {
  from: string;
  to: string;
  summary: Record<RejectReason, { tries: number; people: number }>;
  /** More tries than one answer reads: narrow the dates. */
  truncated: boolean;
}

/** A machine punch whose photo matched nobody (our AI and AWS both): off the day until an org admin releases or rejects it. */
export type HeldStatus = 'held' | 'released' | 'rejected';
export interface HeldPunch {
  id: number;
  punchId: number;
  workDate: string;
  punchedAt: string;
  type: 'in' | 'out';
  source: string;
  matchScore: number | null;
  labourer: { id: number; code: string; name: string; contractorName: string | null; photoUrl: string | null };
  site: { id: number; name: string | null };
  reason: string;
  heldAt: string;
  status: HeldStatus;
  releasedTo: { id: number; code: string; name: string } | null;
  resolvedAt: string | null;
  resolveNote: string | null;
  imageUrl: string | null;
}
export interface HeldPunchPage extends Paged<HeldPunch> {
  /** Count per labourer for the same status, dates and site (not search), most first. */
  people: Array<{ id: number; code: string; name: string; count: number }>;
}
