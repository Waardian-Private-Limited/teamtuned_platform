import type { FieldDef, Values } from '@/features/data-collection/types/dc.types';
import type { SiteLocation } from '@/features/site-layout/api/siteLayout.api';

// Contract: teamtuned_backend/docs/QUALITY_SAFETY_DESIGN.md (API under /api/v1/data-collection/cases).

export type QsKind = 'ncr' | 'snag' | 'safety';
export type QsStatus = 'open' | 'responded' | 'closed' | 'cancelled';
/** due: open and assigned to me, or a response waiting on my approval level. */
export type QsView = 'todo' | 'approve' | 'raised' | 'all' | 'due';
/** A name from the kind's internal / external list, as stored on the record (e.g. 'Internal'). */
export type QsFace = string;
/** A name from the kind's severity list, as stored on the record (e.g. 'High'). */
export type QsSeverity = string;
export type QsListName = 'category' | 'work' | 'action' | 'face' | 'severity';
export type QsLists = Record<QsListName, string[]>;

/** The fields a kind's form can show, hide, require and rename. `location` and `response_text` are always on; `costs` is never required. */
export type QsFieldKey = 'location' | 'category' | 'work' | 'face' | 'action' | 'severity' | 'agency' | 'costs' | 'response_text';
/** `label`: the field's name (the org's, else the built-in one; the server always fills it). */
export interface QsFormField { on: boolean; required: boolean; label: string }
export interface QsFormMedia {
  /** Videos (MP4 / MOV) allowed besides photos. */
  video: boolean;
  /** Live capture only, no gallery (phones). The server cannot check it. */
  camera_only: boolean;
  /** 1 to 10, per issue, response or comment. */
  max_files: number;
  issue_required: boolean;
  response_required: boolean;
  /** Limits of one video (sent by the server, not saved). */
  video_seconds: number;
  video_mb: number;
}
/**
 * Where the phone is when a record is raised or fixed: `record` = saved when the device gives it (never blocks),
 * `required` = raise and respond need location on (inside the site's geofence when it has one; error key `geo`).
 */
export type QsGps = 'record' | 'required';
/** How one kind's form looks: fields, photo and video rules, default due days (null = no default due date), location rule. */
/** direct_close: the site's approvers (and Q&S managers) may fix and close in one step, or close past the remaining levels. */
export interface QsForm { fields: Record<QsFieldKey, QsFormField>; media: QsFormMedia; due_days: number | null; gps?: QsGps; direct_close?: boolean }

export interface Ref { id: number; name: string }
/** `assigned`: from GET /sites, the person works at it (admins also see sites they are not assigned to). */
export interface QsSite { id: number; name: string; code: string | null; assigned?: boolean }

/** Where the phone was for a step: degrees, and accuracy in metres. */
export interface QsGeo { lat: number; lng: number; accuracy: number | null }
/** Sent with every step: the phone's place (when it gave one) and its own time of the step (ISO). */
export interface QsStepPlace { geo?: QsGeo | null; captured_at?: string }

/**
 * An uploaded photo or video (`type` starts with `video/`; `seconds` = its length). `url` is a short-lived link the
 * server adds when it sends a record.
 */
export interface QsPhoto { key: string; name: string; size?: number | null; type?: string | null; url?: string | null; seconds?: number | null }

export interface QsSites { all: boolean; primarySiteId: number | null; sites: QsSite[] }

/** One kind in the meta: its form, lists, extra fields and, at a site, the default assignee and approval chain. */
export interface QsKindMeta {
  label: string;
  form: QsForm;
  lists: QsLists;
  extra: { version_id: number; fields: FieldDef[] } | null;
  defaults: { assignee: Ref | null };
  /** The approval chain a response goes through. Only sent when the meta is asked for a site. */
  approval?: QsMetaApproval;
}

/** Everything the raise form and the register filters need, for every kind. Without a site: no layout, agencies or site defaults. */
export interface QsMeta {
  today: string;
  site: QsSite | null;
  layout: { locations: SiteLocation[] };
  agencies: Ref[];
  kinds: Record<QsKind, QsKindMeta>;
}

export interface QsMetaApproval {
  /** True when the site has no levels for this kind: the person who raised it checks it (the site in-charge if they fixed it themselves). */
  default: boolean;
  steps: { name: string; conditional: boolean }[];
}

export interface QsPerson { id: number; name: string; code: string | null; designation: string | null; on_site: boolean }

/** open: active records I can see. The rest are mine: todo, approve, overdue (of those), due / due_overdue (assigned or waiting on me). */
export interface QsKindCounts { open: number; overdue: number; todo: number; approve: number; due: number; due_overdue: number }
export interface QsSummary {
  kinds: Record<QsKind, QsKindCounts>;
  todo: number; approve: number; overdue: number; due: number; due_overdue: number;
  can: { view_all: boolean; manage: boolean };
}

/** One row of the register. */
export interface QsCase {
  id: number;
  kind: QsKind;
  number: string;
  status: QsStatus;
  site: QsSite;
  location: { location_id: string | null; level: string | null; zone: string | null; text: string | null };
  face: QsFace | null;
  category: string | null;
  work: string | null;
  severity: QsSeverity | null;
  action_required: string | null;
  agency: { contractor_id: number | null; name: string | null } | null;
  raised_by: Ref | null;
  /** Null while open: anyone at the site can answer it. */
  assigned_to: Ref | null;
  /** Older records only: the approver picked on the record before approval came from the site's levels. Null on new records. */
  approver: Ref | null;
  issue_date: string;
  due_date: string | null;
  original_due_date: string | null;
  compliance_date: string | null;
  closed_at: string | null;
  delay_days: number;
  overdue: boolean;
  sent_back_count: number;
  material_cost: number | null;
  worker_cost: number | null;
  total_cost: number | null;
  recover_from_agency: boolean;
  issue_excerpt: string | null;
  /** Link to the first issue photo or video, small. */
  thumb: string | null;
  /** Type of that first item, e.g. 'image/jpeg' or 'video/mp4'. */
  thumb_type: string | null;
  created_at: string;
  updated_at: string;
}

export type QsEventType = 'raised' | 'edited' | 'responded' | 'approved' | 'sent_back' | 'closed' | 'reassigned' | 'due_changed' | 'comment' | 'cancelled' | 'withdrawn';
/**
 * One timeline entry, never overwritten. `created_at` = server time; `captured_at` = the phone's time of the step (later
 * than `created_at` never; earlier when it was saved offline and synced later); `geo` = where the phone was. `data`:
 * edited `{fields, changes:{field:{from,to,from_name?,to_name?}}}`, approved `{level, level_name, input}`, reassigned
 * `{assigned_from(_name), assigned_to(_name)}`, due_changed `{from,to}`, sent_back `{due_from,due_to}`, responded/closed costs.
 */
export interface QsEvent {
  id: number;
  type: QsEventType;
  actor: Ref | null;
  note: string | null;
  photos: QsPhoto[] | null;
  data: Record<string, unknown> | null;
  geo?: QsGeo | null;
  captured_at?: string | null;
  created_at: string;
}

/** When and where something was done: server time, the phone's time, the phone's place. */
export interface QsWhen { at: string; captured_at: string | null; geo: QsGeo | null }
export type QsDecisionType = 'approved' | 'sent_back' | 'withdrawn' | 'closed';
/** direct: closed by Fix & close, without a separate check (the note is the reason). */
export interface QsDecision extends QsWhen { type: QsDecisionType; level: number | null; level_name: string | null; by: Ref | null; note: string | null; direct?: boolean }
export interface QsRoundResponse extends QsWhen {
  by: Ref | null;
  text: string | null;
  photos: QsPhoto[] | null;
  costs: { material_cost: number | null; worker_cost: number | null } | null;
  picked_up: boolean;
  /** The work was added by an approver who closed it at once (Fix & close). */
  direct?: boolean;
}
/** One try at fixing it: the work sent, and every decision on it. */
export interface QsRound { round: number; response: QsRoundResponse; decisions: QsDecision[]; outcome: 'pending' | 'approved' | 'sent_back' | 'withdrawn' }

/** fix_close: Fix & close (open) or Close now (waiting for approval), without a separate check. */
export interface QsCan { edit: boolean; respond: boolean; close: boolean; send_back: boolean; reassign: boolean; change_due: boolean; comment: boolean; cancel: boolean; fix_close?: boolean }

export type QsApprovalStatus = 'pending' | 'approved' | 'rejected' | 'sent_back' | 'withdrawn';
export type QsApprovalStepState = 'approved' | 'rejected' | 'current' | 'skipped' | 'waiting';
export interface QsApprovalApprover { name: string | null; status: string; acted_at: string | null; note: string | null }
export interface QsApprovalStep { name: string; state: QsApprovalStepState; approvers: QsApprovalApprover[] }
/** The latest approval round of a response. */
export interface QsApproval { status: QsApprovalStatus; steps: QsApprovalStep[] }

export interface QsCaseDetail extends QsCase {
  issue_text: string;
  issue_photos: QsPhoto[];
  response_text: string | null;
  response_photos: QsPhoto[];
  observation: string | null;
  extra: { fields: FieldDef[]; values: Values } | null;
  events: QsEvent[];
  can: QsCan;
  /** The kind's form settings (costs, media rules, location rule). */
  form?: QsForm;
  /** When and where it was raised. */
  raised?: QsWhen | null;
  /** Each response with its decisions, oldest first. */
  rounds?: QsRound[];
  /** Null before the first response. */
  approval: QsApproval | null;
}

export interface QsListQuery {
  kind: QsKind;
  view?: QsView;
  status?: QsStatus | 'active';
  overdue?: boolean;
  site_id?: number | null;
  contractor_id?: number | null;
  location_id?: string | null;
  category?: string | null;
  from?: string;
  to?: string;
  q?: string;
  page?: number;
  page_size?: number;
}
export interface QsList {
  items: QsCase[];
  total: number;
  page: number;
  page_size: number;
  counts: Record<QsView, number>;
}

/** Body of a raise (POST /) and of an edit (PUT /:id, without kind and site_id). */
export interface QsIssueInput {
  kind?: QsKind;
  site_id?: number;
  location_id?: string | null;
  level?: string | null;
  zone?: string | null;
  location_text?: string | null;
  face?: QsFace | null;
  category?: string | null;
  work?: string | null;
  severity?: QsSeverity | null;
  action_required?: string | null;
  contractor_id?: number | null;
  agency_name?: string | null;
  /** Null: open, anyone at the site can answer it; whoever answers becomes the assignee. */
  assigned_to: number | null;
  issue_date?: string | null;
  due_date: string;
  issue_text: string;
  issue_photos: QsPhoto[];
  extra_values?: Values;
  client_uuid?: string;
}

export interface QsDashboardQuery { kind?: QsKind | null; site_id?: number | null; from?: string; to?: string }
export interface QsDashboard {
  tiles: { raised: number; open: number; responded: number; closed: number; overdue: number; avg_close_days: number | null; on_time_pct: number | null; total_cost: number; closed_direct?: number };
  by_agency: { name: string; open: number; overdue: number; closed: number; cost: number }[];
  by_location: { name: string; open: number; overdue: number; closed: number }[];
  by_category: { name: string; open: number; closed: number }[];
  ageing: { d0_7: number; d8_15: number; d16_30: number; d30_plus: number };
  trend: { week: string; raised: number; closed: number }[];
}

/** GET /settings: lists and forms per kind (`defaults` = the forms as shipped, fully merged, for "Reset to default"). */
export interface QsSettings {
  lists: Record<QsKind, QsLists>;
  forms: Record<QsKind, QsForm>;
  defaults: Record<QsKind, QsForm>;
  can: { manage: boolean };
}
/** PUT /settings/forms/:kind. What is left out keeps its default. */
export interface QsFormBody {
  fields?: Partial<Record<QsFieldKey, Partial<QsFormField>>>;
  media?: Partial<Pick<QsFormMedia, 'video' | 'camera_only' | 'max_files' | 'issue_required' | 'response_required'>>;
  due_days?: number | null;
  gps?: QsGps;
  direct_close?: boolean;
}
export type QsSitePeople = Record<QsKind, { assignee: Ref | null }>;
/** Who approves at one level: the person who raised it, the site's in-charge, holders of a role at the site, or named people. */
export type QsLevelWho = 'raiser' | 'site_incharge' | 'site_role' | 'people';
/**
 * One approval level of a site and kind. `min_cost` (kinds whose form keeps costs) and `severities` (kinds whose form shows
 * severity; names from its severity list): only then; never on the last level.
 * `all_must_approve`: everyone at the level must approve, not any one; only for a level of several people (2+ named people, a site role, the site in-charge).
 */
export interface QsLevel { name: string; who: QsLevelWho; people: Ref[]; role: Ref | null; all_must_approve: boolean; min_cost: number | null; severities: QsSeverity[] }
export type QsSiteLevels = Record<QsKind, { levels: QsLevel[] }>;
export interface QsSiteSettings { site: QsSite; people: QsSitePeople; approvals: QsSiteLevels; roles: Ref[] }
export interface QsSiteSettingsBody {
  people: Record<QsKind, { assignee_id: number | null }>;
  approvals: Record<QsKind, { levels: { name: string; who: QsLevelWho; employee_ids?: number[]; role_id?: number | null; all_must_approve?: boolean; min_cost?: number | null; severities?: QsSeverity[] }[] }>;
}
