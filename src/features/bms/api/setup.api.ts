import { apiClient } from '@/lib/apiClient';
import type { PartyTag } from './parties.api';

// Contract: teamtuned_backend/docs/BMS_INSPECTIONS_API.md (settings). Base /api/v1/bms.

export type BmsPart = 'quality' | 'safety';
export type Status = 'active' | 'inactive';
export interface Ref { id: number; name: string }

// ---------- checklists

/** check: OK / Not OK / N.A.; number: in range = OK; text: written answer; photo: a photo is the answer. */
export type ItemType = 'check' | 'number' | 'text' | 'photo';
/** When an item needs a photo. */
export type PhotoRule = 'not_ok' | 'always' | 'never';
export type GpsRule = 'record' | 'required';

/** One thing to check. `major`: Not OK rejects the inspection (stops the work). `id` is kept by the server across saves. */
export interface ChecklistItem {
  id?: string;
  text: string;
  type: ItemType;
  major: boolean;
  min?: number | null;
  max?: number | null;
  unit?: string | null;
  photo: PhotoRule;
  help?: string;
}

export interface Checklist {
  id: number;
  name: string;
  part: BmsPart;
  work_type: string | null;
  items: ChecklistItem[];
  /** Goes up when a save changes the items or rules; inspections keep the version they were raised with. */
  version: number;
  /** An NCR (Quality) or safety observation (Safety) is raised for each Not OK item. */
  ncr_on_fail: boolean;
  gps: GpsRule;
  min_photos: number;
  library_code: string | null;
  status: Status;
  updated_at?: string | null;
}

export interface ChecklistBody {
  name: string;
  part: BmsPart;
  work_type: string | null;
  items: ChecklistItem[];
  ncr_on_fail: boolean;
  gps: GpsRule;
  min_photos: number;
}

export interface LibraryChecklist { code: string; name: string; part: BmsPart; work_type: string | null; items: number }
export interface ChecklistList { items: Checklist[]; library: LibraryChecklist[]; can: { setup: boolean } }

// ---------- workflows

export type StagePer = 'level' | 'pour';
export type SignoffRule = 'none' | 'optional' | 'required';
export type ProofRule = 'photo' | 'pdf' | 'either';

/**
 * One stage of a workflow. `per: pour`: one inspection per pour of the level. `hold_point`: every later stage waits for
 * its approval at the place. `wait_ncrs`: every later stage also waits until the NCRs / safety observations its Not OK
 * checks raised there are closed. Both are the org's choice per stage. `wait_days`: days after the stage before it was approved. `weight`: share of the level's
 * progress (all blank, or all filled adding to 100). `status: removed`: taken out of the workflow but used by inspections.
 */
export interface Stage {
  id: number;
  workflow_id?: number;
  sort_order?: number;
  name: string;
  checklist_id: number;
  checklist_name: string | null;
  part: BmsPart | null;
  per: StagePer;
  hold_point: boolean;
  wait_ncrs?: boolean;
  wait_days: number;
  weight: number | null;
  signoff: SignoffRule;
  signoff_tags: PartyTag[];
  proof: ProofRule;
  /** Concrete can be poured at a place only after this stage is approved there (the pour card). */
  before_pour?: boolean;
  /** Raised only after the concrete is in: a finished pour (per pour), or every pour of the level finished (per level). */
  needs_pour?: boolean;
  /** Raised only after the cube results of this age (days) passed for the pours it covers; null = no wait. */
  cube_age?: number | null;
  /** Register gates (BMS_SAFETY_DOCS_API): raised only while an approved permit of this type covers the place now. */
  permit_type?: string | null;
  /** Raised only while a valid document of this type exists for the site, tower or company. */
  document_type?: string | null;
  status: 'active' | 'removed';
}

export interface Workflow { id: number; name: string; work_type: string | null; library_code: string | null; status: Status; stages: Stage[] }

/** Send `id` to keep a stage; a stage left out is deleted (or marked removed when inspections use it). */
export interface StageBody {
  id?: number | null;
  name: string;
  checklist_id: number | null;
  per: StagePer;
  hold_point: boolean;
  wait_ncrs: boolean;
  wait_days: number;
  weight: number | null;
  signoff: SignoffRule;
  signoff_tags: PartyTag[];
  proof: ProofRule;
  before_pour: boolean;
  needs_pour: boolean;
  cube_age: number | null;
  /** Codes from the register settings; the server checks them. */
  permit_type: string | null;
  document_type: string | null;
}
export interface WorkflowBody { name: string; work_type: string | null; stages: StageBody[] }

export interface LibraryWorkflow { code: string; name: string; work_type: string | null; stages: string[] }
export interface WorkflowList { items: Workflow[]; library: LibraryWorkflow[]; can: { setup: boolean } }

// ---------- per site

export type LevelWho = 'raiser' | 'site_incharge' | 'site_role' | 'people';

/** One approval level of a site. `stage_ids: []` = every stage. People and role names come back for screens. */
export interface SiteLevel {
  name: string;
  who: LevelWho;
  employee_ids: number[];
  role_id: number | null;
  stage_ids: number[];
  all_must_approve: boolean;
  people?: { id: number; name: string | null }[];
  role?: { id: number; name: string | null } | null;
}

/** A workflow the site uses; `location_ids: null` = every tower and area. */
export interface SiteWorkflow { workflow_id: number; location_ids: string[] | null }

export interface SiteSetup {
  site: { id: number; name: string; code: string | null };
  workflows: SiteWorkflow[];
  available: Workflow[];
  locations: { id: string; name: string; kind: 'tower' | 'area' }[];
  approvals: { levels: SiteLevel[] };
  roles: Ref[];
  who: { value: LevelWho; label: string }[];
  can: { setup: boolean };
}

export interface SiteSetupBody {
  workflows?: SiteWorkflow[];
  approvals?: { levels: Omit<SiteLevel, 'people' | 'role'>[] };
}

const B = '/bms';
const auth = { withAuth: true };

export const checklists = (status?: Status) => apiClient.get<ChecklistList>(`${B}/checklists`, status ? { status } : undefined, auth);
export const checklist = (id: number) => apiClient.get<Checklist>(`${B}/checklists/${id}`, undefined, auth);
export const createChecklist = (body: ChecklistBody) => apiClient.post<Checklist>(`${B}/checklists`, body, auth);
export const updateChecklist = (id: number, body: ChecklistBody) => apiClient.put<Checklist>(`${B}/checklists/${id}`, body, auth);
export const setChecklistStatus = (id: number, status: Status) => apiClient.post<Checklist>(`${B}/checklists/${id}/status`, { status }, auth);

export const workflows = (status?: Status) => apiClient.get<WorkflowList>(`${B}/workflows`, status ? { status } : undefined, auth);
export const workflow = (id: number) => apiClient.get<Workflow>(`${B}/workflows/${id}`, undefined, auth);
export const createWorkflow = (body: WorkflowBody) => apiClient.post<Workflow>(`${B}/workflows`, body, auth);
export const updateWorkflow = (id: number, body: WorkflowBody) => apiClient.put<Workflow>(`${B}/workflows/${id}`, body, auth);
export const setWorkflowStatus = (id: number, status: Status) => apiClient.post<Workflow>(`${B}/workflows/${id}/status`, { status }, auth);

/** "Use the usual checklists": copies the library's checklists and workflows not yet copied. No codes = all. */
export const installLibrary = (codes?: string[]) =>
  apiClient.post<{ checklists: number; workflows: number }>(`${B}/library/install`, codes?.length ? { codes } : {}, auth);

export const siteSetup = (siteId: number) => apiClient.get<SiteSetup>(`${B}/sites/${siteId}/setup`, undefined, auth);
/** Only what is sent changes. */
export const saveSiteSetup = (siteId: number, body: SiteSetupBody) => apiClient.put<SiteSetup>(`${B}/sites/${siteId}/setup`, body, auth);
