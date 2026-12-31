import { apiClient } from '@/lib/apiClient';
import type { BmsFile } from './inspections.api';
import type { Ref } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_CONCRETE_API.md (concrete: pours, trucks, cubes, curing). Base /api/v1/bms.

export type CuringMethod = 'ponding' | 'wet_hessian' | 'sprinkling' | 'compound' | 'membrane';

export interface ConcreteGrade { name: string; fck: number }
export interface CubeAge { age: number; pct: number }
export interface DeshutteringRow { element: string; days: number }

export interface ConcreteSettings {
  grades: ConcreteGrade[];
  slump: { min: number; max: number };
  max_batch_minutes: number;
  cube: { size_mm: number; per_set: number; ages: CubeAge[]; tolerance: number };
  curing_days: number;
  /** Site-mixed concrete allowed: a pour without an RMC supplier, whose cubes need no truck. False: every pour is RMC. */
  site_mix: boolean;
  /** Fixed list. */
  methods: CuringMethod[];
  /** Reference table for the de-shuttering inspector (IS 456 clause 11.3). */
  deshuttering: DeshutteringRow[];
}

export interface ConcreteSettingsResult { settings: ConcreteSettings; defaults: ConcreteSettings; can: { setup: boolean } }

export interface PourSite { id: number; name: string; code: string | null }

export interface PoursMeta {
  settings: ConcreteSettings;
  sites: PourSite[];
  /** Parties tagged supplier / lab / contractor at the site; only with a site_id the person reaches. */
  suppliers: Ref[];
  labs: Ref[];
  contractors: Ref[];
  can: { setup: boolean; results: boolean };
}

/** pouring (trucks can be added) → done; a failed cube test puts it on_hold until released; cancelled while pouring only. */
export type PourStatus = 'pouring' | 'done' | 'on_hold' | 'cancelled';
/** `active` = pouring or on hold. */
export type PourStatusFilter = PourStatus | 'active';

export interface Pour {
  id: number;
  number: string;
  site: PourSite;
  location_id: string;
  level: string | null;
  zone: string | null;
  place: string;
  grade: string;
  planned_m3: number | null;
  actual_m3: number;
  supplier: Ref | null;
  party: Ref | null;
  pump: string | null;
  status: PourStatus;
  started_at: string;
  ended_at: string | null;
  shortfall_reason: string | null;
  note: string | null;
  cancel_reason: string | null;
  created_by: Ref;
  created_at: string;
}

export interface PourHold {
  set: string;
  age: number;
  average: number;
  target: number;
  case_id: number | null;
  case_number: string | null;
  at: string;
  released: { by: number; reason: string; at: string } | null;
}

export type TruckWarning =
  | { code: 'late'; minutes: number; limit: number }
  | { code: 'slump'; value: number; min: number; max: number };

export type TruckStatus = 'accepted' | 'rejected';

export interface Truck {
  id: number;
  challan_no: string | null;
  vehicle_no: string | null;
  batch_time: string | null;
  arrival_time: string | null;
  /** When the truck left the site. */
  exit_time: string | null;
  m3: number;
  slump_mm: number | null;
  temp_c: number | null;
  status: TruckStatus;
  reject_reason: string | null;
  photos: BmsFile[];
  warnings: TruckWarning[];
  recorded_by: Ref;
  created_at: string;
}

export type CubeDueState = 'due' | 'passed' | 'failed';

export interface CubeResult {
  id: number;
  age_days: number;
  tested_on: string;
  loads: number[];
  strengths: number[];
  average: number;
  target: number;
  passed: boolean;
  report: BmsFile[];
  case_id: number | null;
  entered_by: Ref;
}

export interface CubeSet {
  id: number;
  code: string;
  truck_id: number | null;
  cubes: number;
  cast_on: string;
  lab: Ref | null;
  due: { age: number; due_on: string; state: CubeDueState }[];
  results: CubeResult[];
}

export interface CuringLog { id: number; date: string; method: CuringMethod; photos: BmsFile[]; note: string | null; recorded_by: Ref }

export interface Curing {
  required: number;
  done: number;
  missed: string[];
  complete: boolean;
  next: string | null;
  logs: CuringLog[];
}

export interface PourCan { truck: boolean; /** Set when a truck left; after the pour is finished too. */ truck_exit?: boolean; finish: boolean; cancel: boolean; cubes: boolean; results: boolean; curing: boolean; release: boolean }

export interface PourDetail extends Pour {
  hold: PourHold | null;
  trucks: Truck[];
  cube_sets: CubeSet[];
  /** Cube sets IS 456 asks for by quantity. */
  samples_needed: number;
  curing: Curing;
  can: PourCan;
}

export interface PourQuery {
  site_id?: number | null;
  status?: PourStatusFilter | null;
  grade?: string | null;
  location_id?: string | null;
  /** Empty string: no level. */
  level?: string | null;
  from?: string | null;
  to?: string | null;
  q?: string;
  page?: number;
  page_size?: number;
}
export interface PourList { items: Pour[]; total: number; page: number; page_size: number }

export interface StartPourBody {
  site_id: number;
  location_id: string;
  level?: string | null;
  zone?: string | null;
  grade: string;
  planned_m3?: number | null;
  supplier_party_id?: number | null;
  party_id?: number | null;
  pump?: string | null;
  started_at?: string | null;
  note?: string | null;
  client_uuid?: string;
}

/** A pour place where concrete can start now: its pour card is approved and it has no pour yet. */
export interface ReadyPlace { location_id: string; location_name: string; level: string | null; zone: string | null }
/** `open`: towers with no pour-card stage switched on, where any level and pour can start. */
export interface ReadyPours { items: ReadyPlace[]; open: string[] }

export interface TruckBody {
  challan_no?: string | null;
  vehicle_no?: string | null;
  batch_time?: string | null;
  arrival_time?: string | null;
  exit_time?: string | null;
  m3: number;
  slump_mm?: number | null;
  temp_c?: number | null;
  status?: TruckStatus;
  reject_reason?: string | null;
  photos?: BmsFile[];
}

export interface CubeSetBody { cast_on?: string | null; truck_id?: number | null; cubes?: number | null; lab_party_id?: number | null; code?: string | null }
export interface CubeResultBody {
  age_days: number;
  tested_on?: string | null;
  loads: number[];
  report?: BmsFile[];
  /** Needed when the test fails: who fixes the NCR (1 to 10 people at the site, lead first). */
  ncr_assignees?: number[];
}
export interface CuringBody { date?: string | null; method: CuringMethod; photos?: BmsFile[]; note?: string | null }

export interface CubeDue {
  set_id: number;
  code: string;
  cast_on: string;
  cubes: number;
  pour_id: number;
  number: string;
  grade: string;
  site: PourSite;
  location_id: string;
  level: string | null;
  zone: string | null;
  age: number;
  due_on: string;
  overdue: boolean;
}

const B = '/bms';
const P = `${B}/pours`;
const auth = { withAuth: true };

type Query = Record<string, string | number | boolean | undefined | null>;
const clean = (o: Query, keepEmpty: string[] = []) =>
  Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== undefined && v !== null && (v !== '' || keepEmpty.includes(k)))) as Query;

export const settings = () => apiClient.get<ConcreteSettingsResult>(`${B}/concrete/settings`, undefined, auth);
/** Any part; missing parts keep the defaults. */
export const saveSettings = (body: Partial<ConcreteSettings>) => apiClient.put<ConcreteSettingsResult>(`${B}/concrete/settings`, body, auth);

export const meta = (siteId?: number | null) => apiClient.get<PoursMeta>(`${P}/meta`, clean({ site_id: siteId }), auth);
export const list = (q: PourQuery) => apiClient.get<PourList>(P, clean({ ...q }, ['level']), auth);
export const cubesDue = (siteId?: number | null) => apiClient.get<{ items: CubeDue[] }>(`${P}/cubes-due`, clean({ site_id: siteId }), auth);
/** Where a pour can start now at the site. Anywhere else the server refuses ("Waiting for Pour card to be approved here"). */
export const ready = (siteId: number) => apiClient.get<ReadyPours>(`${P}/ready`, { site_id: siteId }, auth);
export const get = (id: number) => apiClient.get<PourDetail>(`${P}/${id}`, undefined, auth);

export const start = (body: StartPourBody) => apiClient.post<PourDetail>(P, body, auth);
export const finish = (id: number, body: { ended_at?: string | null; shortfall_reason?: string | null }) => apiClient.post<PourDetail>(`${P}/${id}/finish`, body, auth);
export const cancel = (id: number, reason: string) => apiClient.post<PourDetail>(`${P}/${id}/cancel`, { reason }, auth);
export const release = (id: number, reason: string) => apiClient.post<PourDetail>(`${P}/${id}/release`, { reason }, auth);

export const addTruck = (id: number, body: TruckBody) => apiClient.post<PourDetail>(`${P}/${id}/trucks`, body, auth);
/** Send back (rejected) or take back in (accepted) a logged truck, while pouring. */
export const setTruck = (id: number, truckId: number, body: { status: TruckStatus; reject_reason?: string | null }) =>
  apiClient.post<PourDetail>(`${P}/${id}/trucks/${truckId}`, body, auth);

/** When a logged truck left the site; null clears it. */
export const setTruckExit = (id: number, truckId: number, exit_time: string | null) =>
  apiClient.post<PourDetail>(`${P}/${id}/trucks/${truckId}/exit`, { exit_time }, auth);

export const addCubeSet = (id: number, body: CubeSetBody) => apiClient.post<PourDetail>(`${P}/${id}/cube-sets`, body, auth);
export const addCubeResult = (id: number, setId: number, body: CubeResultBody) => apiClient.post<PourDetail>(`${P}/${id}/cube-sets/${setId}/results`, body, auth);

export const logCuring = (id: number, body: CuringBody) => apiClient.post<PourDetail>(`${P}/${id}/curing`, body, auth);

/** Strength N/mm² = load kN × 1000 ÷ (size mm)². */
export const strengthOf = (loadKn: number, sizeMm: number) => (sizeMm > 0 ? (loadKn * 1000) / (sizeMm * sizeMm) : 0);
