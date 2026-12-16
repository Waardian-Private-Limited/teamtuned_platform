import { apiClient } from '@/lib/apiClient';
import type { QsApproval } from '@/features/quality-safety/types/qs.types';
import { saveBlob } from '@/features/quality-safety/utils/qs.utils';
import type { BmsFile } from './inspections.api';
import type { ChecklistItem, Ref } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_SAFETY_DOCS_API.md (register settings, permits to work, toolbox talks, the
// document register, the slab dossier). Base /api/v1/bms. Needs BMS_FEATURE. Incidents are a Quality & Safety kind
// (`incident`) in the cases API. Files go through /bms/inspections/attachments (the BMS upload flow).

// ---------- register settings

export type DocGroup = 'test' | 'calibration' | 'drawing' | 'licence' | 'insurance' | 'other';

/** `checklist_id`: a Safety checklist that must be all OK (or Not needed) to ask. `max_hours`: longest window, 1 to 168. */
export interface PermitType { code: string; name: string; checklist_id: number | null; max_hours: number; active: boolean }
/** `expiry`: valid_to is required. `remind_days`: days before valid_to the reminder goes (0 = only when ended). */
export interface DocumentType { code: string; name: string; group: DocGroup; expiry: boolean; remind_days: number; active: boolean }

export interface RegisterSettings { permit_types: PermitType[]; toolbox_topics: string[]; document_types: DocumentType[] }
/** Codes are made from names when left out. */
export interface RegisterSettingsBody {
  permit_types: (Omit<PermitType, 'code'> & { code?: string | null })[];
  toolbox_topics: string[];
  document_types: (Omit<DocumentType, 'code'> & { code?: string | null })[];
}
export interface RegisterSettingsResult {
  settings: RegisterSettings;
  defaults: RegisterSettings;
  groups: DocGroup[];
  /** Active Safety checklists to pick from. */
  checklists: Ref[];
  can: { setup: boolean };
}

// ---------- shared

export interface FormPlace { id: string; name: string; levels: { name: string; zones: string[] }[] }
export interface SiteRef { id: number; name: string; code?: string | null }

// ---------- permits

/** Stored. `active` covers approved (start not reached) and expired (end passed, not closed) as shown. */
export type PermitStatus = 'requested' | 'active' | 'closed' | 'rejected' | 'cancelled';
/** As shown. */
export type PermitState = 'requested' | 'approved' | 'active' | 'expired' | 'closed' | 'rejected' | 'cancelled';
/** List filter: `live` = requested, approved or active. */
export type PermitStateFilter = 'live' | PermitState;
export type CheckAnswer = 'ok' | 'not_ok' | 'na';

export interface PermitFormType {
  code: string;
  name: string;
  max_hours: number;
  checklist: { name: string; items: (ChecklistItem & { id: string })[] } | null;
}
export interface PermitForm { types: PermitFormType[]; contractors: Ref[]; places: FormPlace[] }

export interface PermitAnswer { item_id: string; answer: CheckAnswer | null; remark?: string | null; photos?: BmsFile[]; value?: number | null; text?: string | null }

export interface Permit {
  id: number;
  number: string;
  site: SiteRef;
  site_id: number;
  type_code: string;
  type_name: string;
  location_id: string | null;
  level: string | null;
  zone: string | null;
  /** "Tower A › Slab 1". */
  place: string | null;
  work: string;
  party: Ref | null;
  workers: number;
  valid_from: string | null;
  valid_to: string | null;
  checklist_version_id: number | null;
  photos: BmsFile[];
  status: PermitStatus;
  state: PermitState;
  requested_by: { id: number; name: string | null };
  approved_at: string | null;
  closed_at: string | null;
  closed_by: { id: number; name: string | null } | null;
  close_note: string | null;
  close_photos: BmsFile[];
  created_at: string | null;
}

export interface PermitDetail extends Permit {
  checklist: { name: string; items: (ChecklistItem & { id: string })[] } | null;
  answers: PermitAnswer[];
  approval: QsApproval | null;
  can: { approve: boolean; reject: boolean; cancel: boolean; close: boolean };
}

export interface PermitBody {
  site_id: number;
  type_code: string;
  location_id: string;
  /** Empty: the whole tower. */
  level?: string | null;
  zone?: string | null;
  work: string;
  party_id?: number | null;
  workers?: number | null;
  /** ISO. Default now; at most an hour back. */
  valid_from?: string | null;
  valid_to: string;
  answers?: PermitAnswer[];
  photos?: BmsFile[];
  client_uuid?: string;
}

export interface PermitQuery {
  site_id?: number | null;
  type?: string | null;
  location_id?: string | null;
  level?: string | null;
  state?: PermitStateFilter | null;
  mine?: boolean;
  page?: number;
  limit?: number;
}
export interface PermitList { items: Permit[]; total: number; page: number; page_size: number; can: { ask: boolean } }

// ---------- toolbox talks

export interface TalkForm {
  date: string;
  topics: string[];
  /** The site team. */
  employees: Ref[];
  /** Present at the site that day (labour attendance). */
  labourers: { id: number; name: string; code?: string | null; contractor: string | null }[];
  contractors: Ref[];
  places: { id: string; name: string }[];
}

export interface Talk {
  id: number;
  number: string;
  site: { id: number; name: string };
  site_id: number;
  talk_date: string;
  topic: string;
  conducted_by: { id: number; name: string | null };
  party: Ref | null;
  location_id: string | null;
  /** "Tower A", or "Whole site". */
  place: string;
  others_count: number;
  attendees_count: number;
  photos: BmsFile[];
  note: string | null;
  created_at: string | null;
}
export interface TalkDetail extends Talk { attendees: { employee_id: number | null; labourer_id: number | null; name: string }[] }

export interface TalkBody {
  site_id: number;
  /** Up to 7 days back, never ahead. */
  talk_date: string;
  topic: string;
  employee_ids: number[];
  labourer_ids: number[];
  others_count: number;
  party_id?: number | null;
  location_id?: string | null;
  photos: BmsFile[];
  note?: string | null;
  client_uuid?: string;
}

export interface TalkQuery { site_id?: number | null; from?: string | null; to?: string | null; q?: string; page?: number; limit?: number }
export interface TalkList { items: Talk[]; total: number; people: number; page: number; page_size: number; can: { record: boolean } }

// ---------- documents

export type DocStatus = 'active' | 'superseded' | 'removed';
export type DocState = 'valid' | 'expiring' | 'expired' | 'failed' | 'superseded' | 'removed';
export type DocResult = 'pass' | 'fail' | 'na';

export interface DocumentForm {
  types: DocumentType[];
  sites: SiteRef[];
  materials: Ref[];
  /** `company`: the caller may add company-wide documents. */
  can: { company: boolean };
  /** With a site. */
  parties?: Ref[];
  places?: { id: string; name: string; levels: string[] }[];
}

export interface RegisterDocument {
  id: number;
  /** null: company-wide. */
  site: { id: number; name: string } | null;
  site_id: number;
  type_code: string;
  type_name: string;
  group: DocGroup;
  number: string | null;
  title: string;
  revision: string | null;
  party: Ref | null;
  location_id: string | null;
  level: string | null;
  /** "Tower A · Slab 1", "Whole site", or "Company" for site 0. */
  place: string;
  material: Ref | null;
  equipment: string | null;
  result: DocResult;
  issued_on: string | null;
  valid_to: string | null;
  files: BmsFile[];
  note: string | null;
  status: DocStatus;
  state: DocState;
  supersedes_id: number | null;
  remove_reason: string | null;
  created_by: Ref | null;
  created_at: string | null;
  can: { manage: boolean };
}
export interface RegisterDocumentDetail extends RegisterDocument { supersedes: { id: number; title: string; revision: string | null } | null }

export interface DocumentBody {
  /** 0 or absent: company-wide (setup or admin only). */
  site_id?: number | null;
  type_code: string;
  title: string;
  number?: string | null;
  revision?: string | null;
  /** Test group only: pass or fail. */
  result?: DocResult | null;
  issued_on?: string | null;
  /** Required when the type has expiry. */
  valid_to?: string | null;
  location_id?: string | null;
  level?: string | null;
  party_id?: number | null;
  material_id?: number | null;
  equipment?: string | null;
  note?: string | null;
  /** 1 to 5, PDF or photo. */
  files: BmsFile[];
  /** A new revision of this document (same type and site): the old one becomes superseded. */
  replaces_id?: number | null;
}

/** Shown states the list filters by (active documents only). */
export type DocFilterState = 'valid' | 'expiring' | 'expired' | 'failed';
export interface DocumentQuery {
  site_id?: number | null;
  /** With a site: also the company-wide documents (the server's default). */
  with_company?: boolean;
  /** Only the company-wide documents. */
  company?: boolean;
  type?: string | null;
  group?: DocGroup | null;
  location_id?: string | null;
  /** Default active. */
  status?: DocStatus | 'all' | null;
  /** Ending within these days, plus the ones already ended. */
  expiring_days?: number | null;
  /** Active documents in this shown state. */
  state?: DocFilterState | null;
  q?: string;
  page?: number;
  limit?: number;
}
export interface DocumentList { items: RegisterDocument[]; total: number; page: number; page_size: number; can: { add: boolean; company: boolean } }

// ---------- slab dossier

export interface DossierEvent { type: string; who: string | null; at: string | null; note: string | null }
export interface DossierInspection {
  id: number; number: string; stage: string; zone: string | null; status: string; result: string | null; rounds: number;
  raised_by: string | null; inspector: string | null; raised_at: string | null; approved_at: string | null; events: DossierEvent[];
}
export interface DossierPour {
  id: number; number: string; zone: string | null; grade: string; planned_m3: number; actual_m3: number; status: string;
  trucks: { count: number; m3: number; rejected: number };
  cubes: { set: string; age: number | null; tested_on: string | null; average: number | null; target: number | null; passed: boolean | null }[];
  curing: { days: number; from: string | null; to: string | null };
}
export interface DossierRecord {
  id: number; kind: string; number: string; category: string | null; severity: string | null; status: string;
  issue_date: string | null; due_date: string | null; closed_at: string | null; text: string;
}
export interface DossierPermit { id: number; number: string; type: string; work: string; state: PermitState; valid_from: string | null; valid_to: string | null; closed_at: string | null }
export interface DossierDocument {
  id: number; type: string; title: string; number: string | null; revision: string | null; result: DocResult; valid_to: string | null; state: DocState;
  /** For the whole site, or the company. */
  whole_site: boolean;
}
export interface DossierMeasurement {
  id: number; number: string; work: string; zone: string | null; quantity: number; unit: string; work_date: string | null; status: string; contract: string; bill: string | null;
}
export interface Dossier {
  site: { id: number; name: string; code: string | null };
  location: { id: string; name: string };
  level: string | null;
  place: string;
  generated_on: string;
  inspections: DossierInspection[];
  pours: DossierPour[];
  records: DossierRecord[];
  permits: DossierPermit[];
  documents: DossierDocument[];
  /** null: no commercial, billing or measure rights. Never carries money. */
  measurements: DossierMeasurement[] | null;
}
export interface DossierQuery { site_id: number; location_id: string; level?: string | null }

const B = '/bms';
const auth = { withAuth: true };
type Query = Record<string, string | number | boolean | undefined | null>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)) as Query;

// register settings
export const registerSettings = () => apiClient.get<RegisterSettingsResult>(`${B}/registers/settings`, undefined, auth);
/** Errors `permit_types.<i>.<field>`, `document_types.<i>.<field>`. */
export const saveRegisterSettings = (body: RegisterSettingsBody) => apiClient.put<RegisterSettingsResult>(`${B}/registers/settings`, body, auth);

// permits
export const permitForm = (siteId: number) => apiClient.get<PermitForm>(`${B}/permits/form`, { site_id: siteId }, auth);
export const permits = (q: PermitQuery) => apiClient.get<PermitList>(`${B}/permits`, clean({ ...q, mine: q.mine ? 1 : null }), auth);
export const permit = (id: number) => apiClient.get<PermitDetail>(`${B}/permits/${id}`, undefined, auth);
/** Starts the approval (request type bms_permit). A not_ok answer is refused (`answers.<id>.answer`). */
export const askPermit = (body: PermitBody) => apiClient.post<PermitDetail>(`${B}/permits`, body, auth);
export const approvePermit = (id: number, note?: string | null) => apiClient.post<PermitDetail>(`${B}/permits/${id}/approve`, { note: note || null }, auth);
export const rejectPermit = (id: number, reason: string) => apiClient.post<PermitDetail>(`${B}/permits/${id}/reject`, { reason }, auth);
export const cancelPermit = (id: number, reason?: string | null) => apiClient.post<PermitDetail>(`${B}/permits/${id}/cancel`, { reason: reason || null }, auth);
export const closePermit = (id: number, body: { note: string; photos?: BmsFile[] }) => apiClient.post<PermitDetail>(`${B}/permits/${id}/close`, body, auth);

// toolbox talks
export const talkForm = (siteId: number, date?: string | null) => apiClient.get<TalkForm>(`${B}/toolbox-talks/form`, clean({ site_id: siteId, date }), auth);
export const talks = (q: TalkQuery) => apiClient.get<TalkList>(`${B}/toolbox-talks`, clean({ ...q }), auth);
export const talk = (id: number) => apiClient.get<TalkDetail>(`${B}/toolbox-talks/${id}`, undefined, auth);
export const recordTalk = (body: TalkBody) => apiClient.post<TalkDetail>(`${B}/toolbox-talks`, body, auth);

// documents
export const documentForm = (siteId?: number | null) => apiClient.get<DocumentForm>(`${B}/documents/form`, clean({ site_id: siteId }), auth);
export const documents = (q: DocumentQuery) => apiClient.get<DocumentList>(`${B}/documents`, clean({
  ...q, with_company: q.with_company === undefined ? null : q.with_company ? 1 : 0, company: q.company ? 1 : null,
}), auth);
export const document = (id: number) => apiClient.get<RegisterDocumentDetail>(`${B}/documents/${id}`, undefined, auth);
export const addDocument = (body: DocumentBody) => apiClient.post<RegisterDocumentDetail>(`${B}/documents`, body, auth);
export const removeDocument = (id: number, reason: string) => apiClient.post<RegisterDocumentDetail>(`${B}/documents/${id}/remove`, { reason }, auth);

// slab dossier
export const dossier = (q: DossierQuery) => apiClient.get<Dossier>(`${B}/dossier`, clean({ ...q }), auth);
/** The same data as a PDF, saved as `slab-record-<site>-<tower>-<level>.pdf`. */
export async function downloadDossierPdf(q: DossierQuery, name: string) {
  const blob = await apiClient<Blob>(`${B}/dossier/pdf`, { ...auth, responseType: 'blob', params: clean({ ...q }) });
  saveBlob(blob, `${name.replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+$/, '')}.pdf`);
}
