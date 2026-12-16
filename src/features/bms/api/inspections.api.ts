import { apiClient } from '@/lib/apiClient';
import type { SiteLocation } from '@/features/site-layout/api/siteLayout.api';
import type { QsApproval, QsGeo, QsPhoto, QsStepPlace } from '@/features/quality-safety/types/qs.types';
import type { PartyTag } from './parties.api';
import type { BmsPart, ChecklistItem, GpsRule, ProofRule, Ref, SignoffRule, Stage, StagePer } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_INSPECTIONS_API.md (inspections). Base /api/v1/bms/inspections.

/** open (to inspect) → submitted (with approvers) → signoff (client sign-off needed) → approved; or rejected / cancelled. */
export type InspectionStatus = 'open' | 'submitted' | 'signoff' | 'approved' | 'rejected' | 'cancelled';
/** ok: all OK; comments: a minor Not OK; rejected: a major Not OK (or an approver rejected). */
export type InspectionResult = 'ok' | 'comments' | 'rejected';
/** The boxes of the list. */
export type InspectionBox = 'todo' | 'approve' | 'signoff' | 'raised' | 'all';
export type Answer = 'ok' | 'not_ok' | 'na';

/** A file as uploaded (`url` added when the server sends a record). */
export type BmsFile = QsPhoto;

export interface StageRef {
  id: number; name: string; per: StagePer; hold_point: boolean; wait_ncrs?: boolean; signoff: SignoffRule; signoff_tags: PartyTag[]; proof: ProofRule;
}

export interface InspectionItem {
  id: number;
  number: string;
  status: InspectionStatus;
  result: InspectionResult | null;
  /** Submissions so far. */
  round: number;
  part: BmsPart;
  site: { id: number; name: string; code: string | null };
  workflow: Ref;
  stage: StageRef;
  place: { location_id: string; level: string | null; zone: string | null; label: string | null };
  party: Ref | null;
  raised_by: Ref;
  /** The inspector. Null only on old inspections raised before one was required (anyone at the site could inspect). */
  assigned_to: Ref | null;
  requested_for: string | null;
  sent_back_count: number;
  reinspection_of: number | null;
  submitted_at: string | null;
  approved_at: string | null;
  signed_off: boolean;
  created_at: string;
}

export interface RoundAnswer { item_id: string; answer: Answer | null; value: number | null; text: string | null; remark: string | null; photos: BmsFile[] }
export interface Round {
  round: number;
  answers: RoundAnswer[];
  result: InspectionResult | null;
  note: string | null;
  photos: BmsFile[];
  submitted_by: Ref | null;
  geo?: QsGeo | null;
  captured_at?: string | null;
  created_at: string;
}

export interface Signoff {
  party_id: number; party_name: string; person_id: number | null; person_name: string; designation: string | null;
  signed_at: string; proof: BmsFile[]; remark: string | null; recorded_by: { id: number; name: string | null }; recorded_at: string;
}

export interface RaisedCase { id: number; kind: 'ncr' | 'snag' | 'safety'; number: string; status: string; item_id: string }

export type EventType = 'raised' | 'submitted' | 'approved' | 'sent_back' | 'rejected' | 'withdrawn' | 'signoff_waiting' | 'completed'
  | 'signed_off' | 'reassigned' | 'cancelled' | 'comment';
export interface InspectionEvent {
  id: number; type: EventType; actor: Ref | null; note: string | null; photos: BmsFile[] | null; data: Record<string, unknown> | null;
  geo: QsGeo | null; captured_at: string | null; at: string;
}

export interface InspectionCan {
  inspect: boolean; approve: boolean; send_back: boolean; reject: boolean; signoff: boolean; reassign: boolean; cancel: boolean; comment: boolean; reinspect: boolean;
}

export interface InspectionChecklist { id: number; version: number; name: string; items: ChecklistItem[]; gps: GpsRule; min_photos: number; ncr_on_fail: boolean }

export interface InspectionDetail extends InspectionItem {
  note: string | null;
  cancel_reason: string | null;
  checklist: InspectionChecklist | null;
  rounds: Round[];
  signoff: Signoff | null;
  cases: RaisedCase[];
  events: InspectionEvent[];
  approval: QsApproval | null;
  can: InspectionCan;
}

export interface MetaWorkflow { id: number; name: string; work_type: string | null; location_ids: string[] | null; stages: Stage[] }
export interface InspectionsMeta {
  today: string;
  sites: { id: number; name: string; code: string | null }[];
  site: { id: number; name: string; code: string | null } | null;
  layout: { locations: SiteLocation[] };
  /** Contractors at the site. */
  parties: Ref[];
  workflows: MetaWorkflow[];
}

export type BoardStateName = 'open' | 'submitted' | 'signoff' | 'approved' | 'can_raise' | 'blocked';
export interface BoardState {
  state: BoardStateName;
  inspection_id?: number;
  number?: string;
  /** Why it is blocked. */
  message?: string | null;
  last_rejected?: { inspection_id: number; number: string };
}
export interface BoardPour extends BoardState { zone: string }
/** A level stage (or a pour stage at a level without pours) carries its state; a pour stage carries `pours`. */
export interface BoardStage extends Partial<BoardState> {
  id: number; name: string; per: StagePer; part: BmsPart | null; hold_point: boolean; signoff: SignoffRule; pours?: BoardPour[];
}
export interface Board {
  site_id: number;
  location: { id: string; name: string };
  level: string | null;
  zones: string[];
  workflows: { id: number; name: string; stages: BoardStage[] }[];
}

export interface InspectionQuery {
  view?: InspectionBox;
  status?: InspectionStatus | 'active' | null;
  site_id?: number | null;
  workflow_id?: number | null;
  stage_id?: number | null;
  party_id?: number | null;
  part?: BmsPart | null;
  location_id?: string | null;
  level?: string | null;
  q?: string;
  page?: number;
  page_size?: number;
}
export interface InspectionList {
  items: InspectionItem[];
  total: number;
  page: number;
  page_size: number;
  counts: { todo: number; approve: number; signoff: number; raised: number };
}

export interface RaiseBody extends QsStepPlace {
  site_id: number;
  stage_id: number;
  location_id: string;
  level?: string | null;
  zone?: string | null;
  party_id?: number | null;
  /** Required: me or one active person working at the site (400 `assigned_to` otherwise). */
  assigned_to: number | null;
  requested_for?: string | null;
  note?: string | null;
  client_uuid?: string;
}

export interface AnswerBody {
  item_id: string; answer: Answer | null; value?: number | null; text?: string | null; remark?: string | null; photos?: BmsFile[];
  /**
   * Needed on a Not OK answer when the checklist raises NCRs on fail: who fixes this check's NCR (or safety observation),
   * 1 to 10 people working at the site, lead first. Each Not OK check is its own case. Error key `answers.<item_id>.ncr_assignees`.
   */
  ncr_assignees?: number[];
}
export interface SubmitBody extends QsStepPlace {
  answers: AnswerBody[];
  photos?: BmsFile[];
  note?: string | null;
  /** @deprecated Old fallback for every Not OK at once; send `ncr_assignees` on each Not OK answer instead. */
  ncr_assignees?: number[];
}

export interface SignoffBody extends QsStepPlace {
  party_id: number;
  person_id?: number | null;
  person_name?: string | null;
  designation?: string | null;
  signed_at?: string | null;
  proof: BmsFile[];
  remark?: string | null;
}

const B = '/bms/inspections';
const auth = { withAuth: true };

type Query = Record<string, string | number | boolean | undefined | null>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Query;

export const meta = (siteId?: number | null) => apiClient.get<InspectionsMeta>(`${B}/meta`, clean({ site_id: siteId }), auth);
export const board = (q: { site_id: number; location_id: string; level?: string | null }) => apiClient.get<Board>(`${B}/board`, clean(q), auth);
export const list = (q: InspectionQuery) => apiClient.get<InspectionList>(B, clean({ ...q }), auth);
export const get = (id: number) => apiClient.get<InspectionDetail>(`${B}/${id}`, undefined, auth);

export const raise = (body: RaiseBody) => apiClient.post<InspectionDetail>(B, body, auth);
export const submit = (id: number, body: SubmitBody) => apiClient.post<InspectionDetail>(`${B}/${id}/submit`, body, auth);
export const approve = (id: number, body: { note?: string | null } & QsStepPlace) => apiClient.post<InspectionDetail>(`${B}/${id}/approve`, body, auth);
export const sendBack = (id: number, body: { reason: string } & QsStepPlace) => apiClient.post<InspectionDetail>(`${B}/${id}/send-back`, body, auth);
export const reject = (id: number, body: { reason: string } & QsStepPlace) => apiClient.post<InspectionDetail>(`${B}/${id}/reject`, body, auth);
export const signoff = (id: number, body: SignoffBody) => apiClient.post<InspectionDetail>(`${B}/${id}/signoff`, body, auth);
export const reassign = (id: number, assignedTo: number) => apiClient.post<InspectionDetail>(`${B}/${id}/reassign`, { assigned_to: assignedTo }, auth);
export const cancel = (id: number, reason: string) => apiClient.post<InspectionDetail>(`${B}/${id}/cancel`, { reason }, auth);
export const comment = (id: number, body: { note?: string; photos?: BmsFile[] } & QsStepPlace) => apiClient.post<InspectionDetail>(`${B}/${id}/comment`, body, auth);
/** Rejected only: a new inspection at the same place. */
export const reinspect = (id: number, body: { assigned_to?: number | null; note?: string | null; requested_for?: string | null }) =>
  apiClient.post<InspectionDetail>(`${B}/${id}/reinspect`, body, auth);

/** A photo or PDF up to 10 MB. Send the file back as it came. */
export const upload = (file: File | Blob, name = 'photo.jpg') => {
  const fd = new FormData();
  fd.append('file', file, (file as File).name || name);
  return apiClient.post<BmsFile>(`${B}/attachments`, fd, auth);
};
