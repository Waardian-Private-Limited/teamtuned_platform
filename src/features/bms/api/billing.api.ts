import { apiClient } from '@/lib/apiClient';
import type { QsApproval } from '@/features/quality-safety/types/qs.types';
import { saveBlob } from '@/features/quality-safety/utils/qs.utils';
import type { BillingMode, Direction } from './commercial.api';
import type { BmsFile } from './inspections.api';
import type { Ref } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_BILLING_API.md (measurements, RA bills, payments, contract ledger).
// Base /api/v1/bms. Needs BMS_COMMERCIAL_FEATURE. Files (photos, proof) go through /bms/inspections/attachments.

export interface SiteRef { id: number; name: string; code?: string | null }

// ---------- measurements

/** submitted (waiting for certification) → certified (billable) or rejected; sent back → draft. */
export type MeasurementStatus = 'draft' | 'submitted' | 'certified' | 'rejected';
export type MeasurementKind = 'item' | 'stage';
export type MeasurementSource = 'manual' | 'pour' | 'inspection';

export interface FormItem { id: number; code: string; description: string; unit: string; source: 'entered' | 'pour'; grade: string | null }
export interface FormContract {
  id: number;
  number: string;
  title: string;
  direction: Direction;
  party: Ref;
  billing_mode: BillingMode;
  /** Null: every tower. */
  location_ids: string[] | null;
  /** `id` is the contract item id. */
  items: FormItem[];
  stages: { stage_id: number; name: string }[];
}
export interface FormPlace { id: string; name: string; levels: { name: string; zones: string[] }[] }
export interface MeasurementForm { contracts: FormContract[]; places: FormPlace[] }

export interface Proposal {
  source: 'pour' | 'inspection';
  source_id: number;
  /** Pour or inspection number. */
  label: string;
  kind: MeasurementKind;
  contract_item_id?: number;
  stage_id?: number;
  item?: { code: string; description: string; unit: string };
  stage?: { name: string };
  location_id: string;
  level: string | null;
  zone: string | null;
  place: string;
  /** m³, or the share of the level (1, or 1/pours for a pour stage). */
  quantity: number;
  work_date: string | null;
}

export interface MeasurementContract { id: number; number: string; title: string; direction: Direction; party: Ref }

export interface Measurement {
  id: number;
  number: string;
  site: SiteRef;
  contract: MeasurementContract;
  kind: MeasurementKind;
  contract_item_id: number | null;
  stage_id: number | null;
  item: { code: string; description: string; unit: string } | null;
  stage: { id: number; name: string } | null;
  location_id: string;
  level: string | null;
  zone: string | null;
  place: string;
  /** For a stage: share of the level (0–1]. A correction may be minus. */
  quantity: number;
  details: string | null;
  source: MeasurementSource;
  source_id: number | null;
  work_date: string | null;
  photos: BmsFile[];
  note: string | null;
  status: MeasurementStatus;
  corrects_id: number | null;
  bill: { id: number; number: string } | null;
  measured_by: Ref;
  certified_at: string | null;
  created_at?: string;
}

export interface MeasurementCan { approve: boolean; send_back: boolean; reject: boolean; edit: boolean; submit: boolean; correct: boolean }

export interface MeasurementDetail extends Measurement {
  corrections: { id: number; number: string; quantity: number; status: MeasurementStatus }[];
  approval: QsApproval | null;
  can: MeasurementCan;
}

export interface MeasurementQuery {
  contract_id?: number | null;
  site_id?: number | null;
  status?: MeasurementStatus | null;
  billed?: 'yes' | 'no' | null;
  from?: string | null;
  to?: string | null;
  mine?: boolean;
  q?: string;
  page?: number;
  page_size?: number;
}
export interface MeasurementList { items: Measurement[]; total: number; page: number; page_size: number; can: { measure: boolean } }

export interface MeasurementBody {
  contract_id: number;
  contract_item_id?: number | null;
  stage_id?: number | null;
  location_id: string;
  level?: string | null;
  zone?: string | null;
  quantity: number;
  work_date?: string | null;
  details?: string | null;
  photos?: BmsFile[];
  note?: string | null;
  client_uuid?: string;
}
export interface MeasurementUpdateBody { quantity: number; work_date?: string | null; details?: string | null; note?: string | null; photos?: BmsFile[] }
/** `quantity`: the change (minus to reduce); `note`: why (required). */
export interface CorrectionBody { quantity: number; note: string; work_date?: string | null; details?: string | null; photos?: BmsFile[] }

// ---------- bills

/** receivable: draft → submitted → approved → certified → paid. payable: draft → submitted → approved → paid. Rejected = void. */
export type BillStatus = 'draft' | 'submitted' | 'approved' | 'certified' | 'paid' | 'void';
/** `open` = approved or certified. */
export type BillStatusFilter = BillStatus | 'open';

export interface BillTotals {
  gross: number; gst_pct: number; gst: number; retention_pct: number; retention: number; advance_recovery: number;
  tds_pct: number; tds: number; adjustments: number; net: number;
  /** Open material recoveries of the contract (payable bills only). */
  recoveries?: number;
}
/** A material recovery a payable bill deducts (from material reconciliation). */
export interface BillRecovery { id: number; material: { id: number; name: string; unit: string }; excess_qty: number; rate: number; amount: number; period_to?: string }
export interface Adjustment { label: string; amount: number }

export interface BillLine {
  /** "i<contract item>@<rate>" or "s<stage>@<rate>": keys the claimed quantities. */
  key: string;
  kind: MeasurementKind;
  contract_item_id: number | null;
  stage_id: number | null;
  code: string | null;
  description: string;
  unit: string;
  previous_qty: number;
  this_qty: number;
  cumulative_qty: number;
  rate: number;
  amount: number;
  claimed_qty?: number | null;
  /** The contractor claimed more than is certified (payable). Not sent by the preview. */
  over_claim?: boolean;
  /** Up to date passes the item's quantity cap. */
  over_cap: boolean;
}

export type PaymentKind = 'bill' | 'retention' | 'advance';
export type PayMode = 'bank' | 'cheque' | 'upi' | 'cash' | 'other';

export interface Payment {
  id: number;
  kind: PaymentKind;
  bill: { id: number; number: string } | null;
  bill_id?: number | null;
  paid_on: string;
  amount: number;
  mode: PayMode;
  reference: string | null;
  note: string | null;
  /** With links, like the certification proof. */
  proof: BmsFile[];
  created_by: Ref | null;
}

export interface Certification {
  person_name: string;
  designation: string | null;
  certified_on: string;
  certified_amount: number;
  proof: BmsFile[];
  remark: string | null;
}

export interface Bill {
  id: number;
  number: string;
  ra_no: number;
  their_number: string | null;
  direction: Direction;
  site: SiteRef;
  contract: { id: number; number: string; title: string };
  party: Ref;
  bill_date: string;
  period_to: string;
  status: BillStatus;
  note: string | null;
  void_reason: string | null;
  totals: BillTotals;
  adjustments: Adjustment[];
  paid: number;
  due: number;
  certification: Certification | null;
  created_by: Ref | null;
  approved_at: string | null;
  created_at?: string;
}

export interface BillCan { edit: boolean; submit: boolean; approve: boolean; send_back: boolean; reject: boolean; certify: boolean; pay: boolean; void: boolean; files: boolean }

export interface BillMeasurement { id: number; number: string; place: string; item: { code: string; description: string; unit: string } | null; stage: { id: number; name: string } | null; quantity: number; work_date: string | null }

export interface BillDetail extends Bill {
  lines: BillLine[];
  measurements: BillMeasurement[];
  payments: Payment[];
  /** Material recoveries this bill deducts. */
  recoveries?: BillRecovery[];
  approval: QsApproval | null;
  can: BillCan;
}

export interface BillPreview {
  contract: { id: number; number: string; title: string; direction: Direction; party: Ref };
  period_to: string;
  lines: BillLine[];
  totals: BillTotals;
  /** Open material recoveries it would deduct. */
  recoveries?: BillRecovery[];
  /** How many measurements it takes. */
  measurements: number;
  /** Items with no rate on a work date, keyed `items.<id>`. */
  errors: Record<string, string>;
}

export interface BillBody {
  contract_id: number;
  period_to?: string | null;
  bill_date?: string | null;
  /** Required for payable. */
  their_number?: string | null;
  adjustments?: Adjustment[];
  /** line key → quantity the contractor claimed (payable). */
  claimed?: Record<string, number>;
  note?: string | null;
}

/** Pickers and filters on the bill screens: sites in reach and their contracts (not draft), no rates. */
export interface BillFormContract { id: number; number: string; title: string; direction: Direction; status: 'active' | 'closed'; site_id: number; party: Ref }
export interface BillForm { sites: SiteRef[]; contracts: BillFormContract[]; can: { bill: boolean } }

export interface BillQuery {
  contract_id?: number | null;
  site_id?: number | null;
  direction?: Direction | null;
  status?: BillStatusFilter | null;
  q?: string;
  page?: number;
  page_size?: number;
}
export interface BillList { items: Bill[]; total: number; page: number; page_size: number; can: { bill: boolean } }

export interface CertifyBody { person_name: string; designation?: string | null; certified_on?: string | null; certified_amount?: number | null; proof: BmsFile[]; remark?: string | null }

export interface PaymentBody {
  contract_id: number;
  kind: PaymentKind;
  bill_id?: number | null;
  amount: number;
  paid_on?: string | null;
  mode: PayMode;
  /** Required for bank, cheque, UPI. */
  reference?: string | null;
  note?: string | null;
  proof?: BmsFile[];
}

export interface LedgerTotals {
  bills: number; gross: number; net: number; paid: number; due: number;
  retention_held: number; retention_released: number; retention_left: number;
  advance_given: number; advance_recovered: number; advance_left: number;
}
export interface Ledger {
  contract: { id: number; number: string; title: string; direction: Direction; party: Ref; advance_amount: number };
  ledger: LedgerTotals;
  /** Newest first, no void. */
  bills: Bill[];
  payments: Payment[];
  can: { bill: boolean };
}

const B = '/bms';
const auth = { withAuth: true };
type Query = Record<string, string | number | boolean | undefined | null>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)) as Query;

// measurements
export const measurementForm = (siteId: number) => apiClient.get<MeasurementForm>(`${B}/measurements/form`, { site_id: siteId }, auth);
export const proposals = (contractId: number) => apiClient.get<{ items: Proposal[] }>(`${B}/measurements/proposals`, { contract_id: contractId }, auth);
export const acceptProposals = (contractId: number, items: { source: Proposal['source']; source_id: number }[]) =>
  apiClient.post<{ created: number; ids: number[] }>(`${B}/measurements/accept`, { contract_id: contractId, items }, auth);
export const measurements = (q: MeasurementQuery) => apiClient.get<MeasurementList>(`${B}/measurements`, clean({ ...q, mine: q.mine ? 1 : null }), auth);
export const measurement = (id: number) => apiClient.get<MeasurementDetail>(`${B}/measurements/${id}`, undefined, auth);
/** Goes straight to certification (status submitted). */
export const createMeasurement = (body: MeasurementBody) => apiClient.post<MeasurementDetail>(`${B}/measurements`, body, auth);
export const updateMeasurement = (id: number, body: MeasurementUpdateBody) => apiClient.put<MeasurementDetail>(`${B}/measurements/${id}`, body, auth);
export const submitMeasurement = (id: number) => apiClient.post<MeasurementDetail>(`${B}/measurements/${id}/submit`, {}, auth);
export const approveMeasurement = (id: number, note?: string | null) => apiClient.post<MeasurementDetail>(`${B}/measurements/${id}/approve`, { note: note || null }, auth);
export const sendBackMeasurement = (id: number, reason: string) => apiClient.post<MeasurementDetail>(`${B}/measurements/${id}/send-back`, { reason }, auth);
export const rejectMeasurement = (id: number, reason: string) => apiClient.post<MeasurementDetail>(`${B}/measurements/${id}/reject`, { reason }, auth);
/** → the new correction. */
export const correctMeasurement = (id: number, body: CorrectionBody) => apiClient.post<MeasurementDetail>(`${B}/measurements/${id}/correct`, body, auth);

// bills
export const billForm = () => apiClient.get<BillForm>(`${B}/bills/form`, undefined, auth);
export const billPreview = (contractId: number, periodTo?: string | null) =>
  apiClient.get<BillPreview>(`${B}/bills/preview`, clean({ contract_id: contractId, period_to: periodTo }), auth);
export const bills = (q: BillQuery) => apiClient.get<BillList>(`${B}/bills`, clean({ ...q }), auth);
export const bill = (id: number) => apiClient.get<BillDetail>(`${B}/bills/${id}`, undefined, auth);
export const createBill = (body: BillBody) => apiClient.post<BillDetail>(`${B}/bills`, body, auth);
export const updateBill = (id: number, body: BillBody) => apiClient.put<BillDetail>(`${B}/bills/${id}`, body, auth);
export const submitBill = (id: number) => apiClient.post<BillDetail>(`${B}/bills/${id}/submit`, {}, auth);
export const approveBill = (id: number, note?: string | null) => apiClient.post<BillDetail>(`${B}/bills/${id}/approve`, { note: note || null }, auth);
export const sendBackBill = (id: number, reason: string) => apiClient.post<BillDetail>(`${B}/bills/${id}/send-back`, { reason }, auth);
export const rejectBill = (id: number, reason: string) => apiClient.post<BillDetail>(`${B}/bills/${id}/reject`, { reason }, auth);
export const certifyBill = (id: number, body: CertifyBody) => apiClient.post<BillDetail>(`${B}/bills/${id}/certify`, body, auth);
export const voidBill = (id: number, reason: string) => apiClient.post<BillDetail>(`${B}/bills/${id}/void`, { reason }, auth);

/** The bill abstract as a PDF, saved as `<number>.pdf`. */
export async function downloadBillPdf(id: number, number: string) {
  const blob = await apiClient<Blob>(`${B}/bills/${id}/pdf`, { ...auth, responseType: 'blob' });
  saveBlob(blob, `${number}.pdf`);
}
/** Tally XML voucher (approved, certified or paid only), saved as `<number>-tally.xml`. */
export async function downloadBillTally(id: number, number: string) {
  const blob = await apiClient<Blob>(`${B}/bills/${id}/tally`, { ...auth, responseType: 'blob' });
  saveBlob(blob, `${number}-tally.xml`);
}

// payments and ledger
/** → the contract's ledger. */
export const pay = (body: PaymentBody) => apiClient.post<Ledger>(`${B}/payments`, body, auth);
export const ledger = (contractId: number) => apiClient.get<Ledger>(`${B}/contracts/${contractId}/ledger`, undefined, auth);
