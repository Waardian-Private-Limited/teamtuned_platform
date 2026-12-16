import { apiClient } from '@/lib/apiClient';
import type { BmsFile } from './inspections.api';
import type { Ref } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_MATERIALS_API.md (materials list, store settings, site store, norms,
// reconciliation, recoveries). Base /api/v1/bms. Store and materials need BMS_FEATURE; norms, reconciliation and
// recoveries need BMS_COMMERCIAL_FEATURE. Files (challan photos, test certificates) go through /bms/inspections/attachments.

export type MaterialKind = 'steel' | 'cement' | 'rmc' | 'sand' | 'aggregate' | 'bricks' | 'blocks' | 'diesel' | 'other';
export type MaterialStatus = 'active' | 'removed';

export interface Material {
  id: number;
  code: string;
  name: string;
  kind: MaterialKind;
  unit: string;
  /** RMC grade like M25, bar size like 12MM. */
  grade: string | null;
  /** Allowed over the norm. */
  wastage_pct: number;
  /** ₹ per unit; left out for store-only people. */
  recovery_rate?: number;
  status: MaterialStatus;
  sort_order: number;
}

export interface MaterialBody {
  code: string;
  name: string;
  kind: MaterialKind;
  unit: string;
  grade?: string | null;
  wastage_pct?: number | null;
  recovery_rate?: number | null;
}

export interface MaterialList { items: Material[]; kinds: MaterialKind[]; can: { setup: boolean } }

// ---------- store settings

export type Need = 'optional' | 'required';
export interface StoreSettings {
  /** false: an issue, transfer, wastage or minus count cannot take stock below zero. */
  allow_negative_stock: boolean;
  challan_photo: Need;
  certificate: Need;
  /** Inwards of these kinds need a test certificate when `certificate` is required. */
  certificate_kinds: MaterialKind[];
  /** How many days back an entry may be dated. */
  backdate_days: number;
}
export interface StoreSettingsResult { settings: StoreSettings; defaults: StoreSettings; kinds: MaterialKind[]; can: { setup: boolean } }

// ---------- store

/** What a person records; `transfer` is saved as transfer_out here and transfer_in at the other site. */
export type EntryKind = 'inward' | 'issue' | 'return' | 'transfer' | 'wastage' | 'adjust';
/** What the register holds. */
export type TxnKind = 'inward' | 'issue' | 'return' | 'transfer_out' | 'transfer_in' | 'wastage' | 'adjust';
/** Register filter: any kind, or `transfer` for both sides. */
export type TxnKindFilter = TxnKind | 'transfer';

export interface MaterialRef { id: number; code: string; name: string; unit: string; kind: MaterialKind }
export interface StorePlace { id: string; name: string; levels: { name: string; zones: string[] }[] }
export interface StoreSite { id: number; name: string; code?: string | null }

export interface Stock {
  material: MaterialRef;
  material_id: number;
  received: number;
  issued: number;
  returned: number;
  transferred_in: number;
  transferred_out: number;
  wasted: number;
  adjusted: number;
  balance: number;
  last_inward: string | null;
}

export interface StoreMeta {
  settings: StoreSettings;
  /** Active, no rates. */
  materials: Material[];
  /** Sites in reach. */
  sites: StoreSite[];
  can: { record: boolean; setup: boolean; reconcile: boolean };
  // With a site in reach:
  suppliers?: Ref[];
  contractors?: Ref[];
  customers?: Ref[];
  places?: StorePlace[];
  transfer_sites?: StoreSite[];
  stock?: Stock[];
}

export interface Entry {
  id: number;
  number: string;
  site: { id: number; name: string };
  site_id?: number;
  kind: TxnKind;
  material: MaterialRef;
  quantity: number;
  txn_date: string;
  party: Ref | null;
  free_issue: boolean;
  location_id: string | null;
  level: string | null;
  zone: string | null;
  /** "Tower A › Slab 4 › Pour 2". */
  place: string | null;
  other_site: { id: number; name: string } | null;
  pair_id: number | null;
  challan_no: string | null;
  vehicle_no: string | null;
  rate: number | null;
  photos: BmsFile[];
  certificates: BmsFile[];
  note: string | null;
  status: 'active' | 'void';
  void_reason: string | null;
  created_by: Ref | null;
  created_at: string | null;
}
export interface EntryDetail extends Entry { place: string | null; can: { void: boolean } }

export interface EntryBody {
  site_id: number;
  kind: EntryKind;
  material_id: number;
  /** Above zero; `adjust` is + or −. */
  quantity: number;
  txn_date?: string | null;
  /** inward: supplier (or the client with free_issue); issue / return: contractor (none = own team). */
  party_id?: number | null;
  free_issue?: boolean;
  /** Issue only: where it is used. */
  location_id?: string | null;
  level?: string | null;
  zone?: string | null;
  /** Transfer only. */
  to_site_id?: number | null;
  challan_no?: string | null;
  vehicle_no?: string | null;
  /** Inward ₹ per unit. */
  rate?: number | null;
  photos?: BmsFile[];
  certificates?: BmsFile[];
  /** Required for wastage and adjust. */
  note?: string | null;
  client_uuid?: string;
}

export interface TxnQuery {
  site_id?: number | null;
  material_id?: number | null;
  kind?: TxnKindFilter | null;
  party_id?: number | null;
  from?: string | null;
  to?: string | null;
  with_void?: boolean;
  q?: string;
  page?: number;
  page_size?: number;
}
export interface TxnList { items: Entry[]; total: number; page: number; page_size: number; can: { record: boolean } }

// ---------- norms

export type NormBasis = 'pour' | 'boq_item';
export interface Norm {
  material_id: number;
  basis: NormBasis;
  /** Pour basis: concrete grade. */
  grade: string;
  /** BOQ item basis (site only); 0 otherwise. */
  boq_item_id: number;
  qty_per_unit: number;
  /** null: the material's. */
  wastage_pct: number | null;
}
export interface EffectiveNorm extends Norm { from: 'account' | 'site' }
export interface NormBoqItem { id: number; code: string; description: string; unit: string; source: string; grade: string | null }
export interface Norms {
  /** 0: the whole company. */
  site_id: number;
  account: Norm[];
  site: Norm[];
  effective: (Norm & { from?: 'account' | 'site' })[];
  /** Concrete grades from settings and norms. */
  grades: string[];
  materials: Material[];
  boq_items: NormBoqItem[];
  can: { edit: boolean };
}

// ---------- reconciliation

export interface ReconRow {
  /** null: own team (never charged). */
  party: Ref | null;
  party_id: number | null;
  material: MaterialRef;
  material_id: number;
  unit: string;
  wastage_pct: number;
  theoretical: number;
  allowed: number;
  issued: number;
  returned: number;
  /** issued − returned. */
  actual: number;
  variance: number;
  variance_pct: number | null;
  excess: number;
  settled: number;
  to_recover: number;
  rate: number;
  amount: number;
  /** Less used than the norm (check quality). */
  short: boolean;
  /** Issued with no norm for the work. */
  no_norm: boolean;
  basis: { basis: NormBasis; key: string | number; work: number; per: number }[];
  /** The contractor's active payable contracts at the site. */
  contracts: { id: number; number: string; title: string }[];
}
export interface RmcRow {
  material: { id: number; name: string; unit: string; grade: string | null };
  received: number;
  poured: number;
  difference: number;
  difference_pct: number | null;
}
export interface Reconciliation {
  site_id: number; to: string; items: ReconRow[]; rmc: RmcRow[];
  /** Contractors at the site, for the filter. */
  contractors: Ref[];
  can: { recover: boolean };
}

// ---------- recoveries

export type RecoveryStatus = 'open' | 'waived';
/** `billed`: in a bill. */
export type RecoveryFilter = 'open' | 'billed' | 'waived';
export interface Recovery {
  id: number;
  site_id: number;
  /** null: waived without a contract. */
  contract: { id: number; number: string; title: string } | null;
  party: Ref;
  material: { id: number; name: string; unit: string };
  period_to: string;
  theoretical_qty: number;
  allowed_qty: number;
  actual_qty: number;
  excess_qty: number;
  rate: number;
  amount: number;
  status: RecoveryStatus;
  bill: { id: number; number: string; status: string } | null;
  note: string | null;
  waive_reason: string | null;
  created_by: Ref | null;
  created_at: string | null;
}
export interface RecoveryBody {
  site_id: number;
  party_id: number;
  material_id: number;
  /** Not needed with waive. */
  contract_id?: number | null;
  to?: string | null;
  /** Default: all still open (at most that). */
  quantity?: number | null;
  /** Default: the material's. */
  rate?: number | null;
  note?: string | null;
  waive?: boolean;
  /** Required with waive. */
  reason?: string | null;
}

const B = '/bms';
const auth = { withAuth: true };
type Query = Record<string, string | number | boolean | undefined | null>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)) as Query;

// store settings and materials list
export const storeSettings = () => apiClient.get<StoreSettingsResult>(`${B}/store/settings`, undefined, auth);
export const saveStoreSettings = (body: StoreSettings) => apiClient.put<StoreSettingsResult>(`${B}/store/settings`, body, auth);
export const materials = (opts: { removed?: boolean } = {}) => apiClient.get<MaterialList>(`${B}/materials`, clean({ include_removed: opts.removed ? 1 : null }), auth);
export const createMaterial = (body: MaterialBody) => apiClient.post<Material>(`${B}/materials`, body, auth);
export const updateMaterial = (id: number, body: MaterialBody) => apiClient.put<Material>(`${B}/materials/${id}`, body, auth);
export const setMaterialStatus = (id: number, status: MaterialStatus) => apiClient.post<Material>(`${B}/materials/${id}/status`, { status }, auth);
/** Adds starter materials whose codes are missing, and site-mix norms for the whole company. Running again adds nothing. */
export const installLibrary = () => apiClient.post<MaterialList & { added: number }>(`${B}/materials/library`, {}, auth);

// store
export const storeMeta = (siteId?: number | null) => apiClient.get<StoreMeta>(`${B}/store/meta`, clean({ site_id: siteId }), auth);
export const stock = (siteId: number) => apiClient.get<{ items: Stock[] }>(`${B}/store/stock`, { site_id: siteId }, auth);
export const txns = (q: TxnQuery) => apiClient.get<TxnList>(`${B}/store/txns`, clean({ ...q, with_void: q.with_void ? 1 : null }), auth);
export const txn = (id: number) => apiClient.get<EntryDetail>(`${B}/store/txns/${id}`, undefined, auth);
export const createTxn = (body: EntryBody) => apiClient.post<EntryDetail>(`${B}/store/txns`, body, auth);
/** A transfer voids both sides (void it from the sending site). */
export const voidTxn = (id: number, reason: string) => apiClient.post<EntryDetail>(`${B}/store/txns/${id}/void`, { reason }, auth);

// norms
/** No site: the whole company. */
export const norms = (siteId?: number | null) => apiClient.get<Norms>(`${B}/materials/norms`, clean({ site_id: siteId }), auth);
/** Replaces that scope (no site: the whole company). Errors `norms.<i>.<field>`. */
export const saveNorms = (siteId: number | null, list: Norm[]) =>
  apiClient.put<Norms>(`${B}/materials/norms`, { ...(siteId ? { site_id: siteId } : {}), norms: list }, auth);

// reconciliation and recoveries
export const reconciliation = (q: { site_id: number; to?: string | null; party_id?: number | null }) =>
  apiClient.get<Reconciliation>(`${B}/materials/reconciliation`, clean({ ...q }), auth);
export const recoveries = (q: { site_id?: number | null; contract_id?: number | null; status?: RecoveryFilter | null }) =>
  apiClient.get<{ items: Recovery[]; can: { recover: boolean } }>(`${B}/materials/recoveries`, clean({ ...q }), auth);
export const recover = (body: RecoveryBody) => apiClient.post<Recovery>(`${B}/materials/recoveries`, body, auth);
export const waiveRecovery = (id: number, reason: string) => apiClient.post<Recovery>(`${B}/materials/recoveries/${id}/waive`, { reason }, auth);
/** Charged by mistake: the excess shows again. Only while open and not in a bill. */
export const deleteRecovery = (id: number) => apiClient.delete<{ deleted: number }>(`${B}/materials/recoveries/${id}`, auth);
