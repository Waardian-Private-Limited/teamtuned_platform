import { apiClient } from '@/lib/apiClient';
import type { Ref } from './setup.api';
import type { StagePer } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_COMMERCIAL_API.md (BOQ, estimates, contracts, estimate vs actual).
// Base /api/v1/bms. Needs BMS_COMMERCIAL_FEATURE (403 `feature_disabled` without it).

export interface SiteRef { id: number; name: string; code?: string | null }
export interface Can { manage: boolean }

export interface CommercialMeta {
  units: string[];
  work_types: string[];
  grades: string[];
  sites: { id: number; name: string; code: string | null }[];
  can: Can;
}

// ---------- BOQ

/** entered: measured later (phase 5); pour: executed quantity comes from pours of `grade`. */
export type BoqSource = 'entered' | 'pour';
export type BoqStatus = 'active' | 'removed';

export interface BoqItem {
  id: number;
  site_id: number;
  code: string;
  description: string;
  unit: string;
  work_type: string | null;
  rate: number | null;
  source: BoqSource;
  grade: string | null;
  sort_order: number;
  status: BoqStatus;
  /** Sum of its estimate cells. */
  estimate: number;
  /** estimate × rate, or null without a rate. */
  amount: number | null;
}

export interface BoqBody {
  site_id: number;
  code: string;
  description: string;
  unit: string;
  work_type?: string | null;
  rate?: number | null;
  source?: BoqSource;
  grade?: string | null;
}
export type BoqImportRow = Omit<BoqBody, 'site_id'>;

// ---------- estimates

export interface EstimatePlace { id: string; name: string; kind: string; levels: { name: string; zones: string[] }[] }
export interface EstimateCell { item_id: number; location_id: string; level: string | null; zone: string | null; quantity: number | null }
export interface Estimates {
  site: SiteRef;
  places: EstimatePlace[];
  items: { id: number; code: string; description: string; unit: string }[];
  cells: EstimateCell[];
  can: Can;
}
export interface SpreadBody {
  item_id: number;
  total: number;
  /** Empty: every tower. */
  location_ids?: string[];
  by: 'level' | 'pour';
  /** "<location>|<level>|<zone>" → weight. */
  weights?: Record<string, number>;
}

export interface EvaRow {
  id: number; code: string; description: string; unit: string; source: BoqSource; grade: string | null;
  estimate: number;
  /** Null: measured later. */
  actual: number | null;
  diff: number | null;
  towers: { location_id: string; name: string; estimate: number; actual: number | null; diff: number | null }[];
}

// ---------- contracts

/** receivable: "We bill them"; payable: "They bill us". */
export type Direction = 'receivable' | 'payable';
export type BillingMode = 'item' | 'stage' | 'both';
export type ContractStatus = 'draft' | 'active' | 'closed';

export interface Contract {
  id: number;
  site: SiteRef;
  party: Ref;
  direction: Direction;
  number: string;
  title: string;
  billing_mode: BillingMode;
  work_types: string[];
  location_ids: string[] | null;
  level_value: number | null;
  level_values: Record<string, number> | null;
  retention_pct: number;
  retention_terms: string | null;
  advance_amount: number;
  advance_recovery_pct: number;
  gst_pct: number;
  tds_pct: number;
  start_date: string | null;
  end_date: string | null;
  status: ContractStatus;
  note: string | null;
  /** Some lists send the worth total; shown when present. */
  worth_total?: number | null;
}

export interface ContractItem {
  id: number; boq_item_id: number; code: string; description: string; unit: string; source: BoqSource; grade: string | null;
  quantity_cap: number | null;
  /** Newest first. */
  rates: { rate: number; from_date: string }[];
  rate_today: number | null;
}
export interface ContractStage { stage_id: number; pct: number; name: string; workflow: Ref }
export interface Worth {
  stages: { stage_id: number; name: string; pct: number; levels_done: number; amount: number }[];
  items: { boq_item_id: number; code: string; quantity: number | null; over_cap?: boolean; rate: number | null; amount: number | null; waits?: 'measurement' }[];
  total: number;
  contract_value: number | null;
}
export interface ContractDetail extends Contract {
  items: ContractItem[];
  stages: ContractStage[];
  worth: Worth;
  can: { manage: boolean; activate: boolean; close: boolean; reopen: boolean };
}

export interface ContractForm {
  customers: Ref[];
  contractors: Ref[];
  boq: { id: number; code: string; description: string; unit: string; rate: number | null; source: BoqSource; grade: string | null }[];
  stages: { id: number; name: string; per: StagePer; workflow: Ref; location_ids: string[] | null }[];
  locations: { id: string; name: string; levels: string[] }[];
  work_types: string[];
}

export interface ContractBody {
  site_id: number;
  direction: Direction;
  party_id: number | null;
  title: string;
  number: string;
  billing_mode: BillingMode;
  work_types: string[];
  location_ids: string[] | null;
  level_value: number | null;
  level_values: Record<string, number>;
  retention_pct: number | null;
  retention_terms: string;
  advance_amount: number | null;
  advance_recovery_pct: number | null;
  gst_pct: number | null;
  tds_pct: number | null;
  start_date: string | null;
  end_date: string | null;
  note: string;
  items: { boq_item_id: number; rate: number | null; from_date: string | null; quantity_cap: number | null }[];
  stages: { stage_id: number; pct: number | null }[];
}

export interface ContractQuery { site_id?: number | null; direction?: Direction | null; status?: ContractStatus | null; party_id?: number | null; q?: string }

const B = '/bms';
const auth = { withAuth: true };
type Query = Record<string, string | number | boolean | undefined | null>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Query;

export const meta = () => apiClient.get<CommercialMeta>(`${B}/commercial/meta`, undefined, auth);

/**
 * BOQ of a site. The contract lists active items only; `removed: true` also asks for removed items (`include_removed`)
 * so they can be brought back, which the server may ignore.
 */
export const boq = (siteId: number, opts: { removed?: boolean } = {}) =>
  apiClient.get<{ site: SiteRef; items: BoqItem[]; can: Can }>(`${B}/boq`, clean({ site_id: siteId, include_removed: opts.removed ? 1 : null }), auth);
export const createBoq = (body: BoqBody) => apiClient.post<BoqItem>(`${B}/boq`, body, auth);
export const updateBoq = (id: number, body: BoqBody) => apiClient.put<BoqItem>(`${B}/boq/${id}`, body, auth);
export const setBoqStatus = (id: number, status: BoqStatus) => apiClient.post<BoqItem>(`${B}/boq/${id}/status`, { status }, auth);
/** All or nothing; errors keyed `rows.<i>.<field>`. */
export const importBoq = (siteId: number, rows: BoqImportRow[]) => apiClient.post<{ added: number; updated: number }>(`${B}/boq/import`, { site_id: siteId, rows }, auth);

export const estimates = (siteId: number) => apiClient.get<Estimates>(`${B}/estimates`, { site_id: siteId }, auth);
/** `quantity: null` clears a cell. */
export const saveCells = (siteId: number, cells: EstimateCell[]) => apiClient.put<Estimates>(`${B}/estimates`, { site_id: siteId, cells }, auth);
export const spread = (siteId: number, body: SpreadBody) => apiClient.put<Estimates>(`${B}/estimates`, { site_id: siteId, spread: body }, auth);

export const estimateVsActual = (siteId: number) => apiClient.get<{ site: SiteRef; items: EvaRow[] }>(`${B}/estimate-vs-actual`, { site_id: siteId }, auth);

export const contracts = (q: ContractQuery) => apiClient.get<{ items: Contract[]; can: Can }>(`${B}/contracts`, clean({ ...q }), auth);
export const contractForm = (siteId: number) => apiClient.get<ContractForm>(`${B}/contracts/form`, { site_id: siteId }, auth);
export const contract = (id: number) => apiClient.get<ContractDetail>(`${B}/contracts/${id}`, undefined, auth);
export const createContract = (body: ContractBody) => apiClient.post<ContractDetail>(`${B}/contracts`, body, auth);
export const updateContract = (id: number, body: ContractBody) => apiClient.put<ContractDetail>(`${B}/contracts/${id}`, body, auth);
export const setContractStatus = (id: number, status: ContractStatus) => apiClient.post<ContractDetail>(`${B}/contracts/${id}/status`, { status }, auth);
