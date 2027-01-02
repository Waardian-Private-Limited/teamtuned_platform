import type { FieldDef, Values } from '@/features/data-collection/types/dc.types';
import type { SiteLocation } from '@/features/site-layout/api/siteLayout.api';

// Contract: teamtuned_backend/docs/QUALITY_SAFETY_DESIGN.md (API under /api/v1/data-collection/cases).

export type QsKind = 'ncr' | 'snag' | 'safety' | 'safety_ncr' | 'incident';
/** BMS parts: Quality (NCR, snag) and Safety (safety observation, safety NCR, incident). */
export type QsPart = 'quality' | 'safety';
/** raise: may raise records of the part (QUALITY_RAISE / SAFETY_RAISE or any other right of the part). */
export type QsPartRights = Record<QsPart, { raise: boolean; view: boolean; manage: boolean }>;
export type QsStatus = 'open' | 'responded' | 'closed' | 'cancelled';
/** due: open and assigned to me, or a response waiting on my approval level. */
export type QsView = 'todo' | 'approve' | 'raised' | 'all' | 'due';
/** A name from the kind's internal / external list, as stored on the record (e.g. 'Internal'). */
export type QsFace = string;
/** A name from the kind's severity list, as stored on the record (e.g. 'High'). */
export type QsSeverity = string;
export type QsListName = 'category' | 'work' | 'action' | 'face' | 'severity';
/** Sub-types under each type (category): `{ "<type>": ["sub-type", ...] }`. Suggestions; any text is taken. */
export type QsSubtypes = Record<string, string[]>;
export type QsLists = Record<QsListName, string[]> & { subcategory: QsSubtypes };
/** Who raised the issue: our own team, or the client (or their PMC). */
export type QsSource = 'internal' | 'client';
export type QsPriority = 'low' | 'medium' | 'high' | 'critical';

/**
 * The fields a kind's form can show, hide, require and rename. `location` and `response_text` are always on; `costs`,
 * `source` and `priority` are never required (source and priority always hold a value).
 */
export type QsFieldKey = 'source' | 'location' | 'category' | 'subcategory' | 'priority' | 'work' | 'face' | 'action' | 'severity' | 'agency' | 'costs' | 'debit' | 'response_text';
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
export interface QsForm { fields: Record<QsFieldKey, QsFormField>; media: QsFormMedia; due_days: number | null; /** Days for each priority (while the priority field is on), instead of `due_days`. */ due_by_priority?: Record<QsPriority, number> | null; gps?: QsGps; direct_close?: boolean; /** Safety kinds: whether the debit picker lists everyone; off = type a name to find it. */ debit_lists?: QsDebitLists }
export interface QsDebitLists { contractors: boolean; labourers: boolean }
/** The final approver's choice for a record's debits: charge them, or hold them (parked, not charged). */
export type QsDebitDecision = 'debit' | 'park';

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
  /** Debits pick labour contractors and labourers: available when the organization has Labour (migration 223). */
  debit?: { available: boolean };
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
  /** view_all / manage: any part. parts: per BMS part. */
  can: { view_all: boolean; manage: boolean; parts: QsPartRights };
}

/**
 * A debit (fine) on a Safety record: a labour contractor, or one of its labourers (`labourer` null = the contractor
 * itself). Recorded and reported only; Labour Payable does not change.
 */
export interface QsDebit { contractor: Ref; labourer: { id: number; name: string; code: string | null } | null; amount: number }
/** A debit line as raise / edit send it. One line per contractor or labourer, amount above 0, at most 50 lines. */
export interface QsDebitInput { contractor_id: number; labourer_id: number | null; amount: number }
/** GET /cases/debit/contractors: labour contractors at the site, with their active labour count there. */
export interface QsDebitContractor { id: number; code: string | null; name: string; /** Left out when the contractor list is hidden. */ labour_count?: number }
/** GET /cases/debit/labourers: active labourers of one contractor at the site. */
export interface QsDebitLabourer { id: number; code: string | null; name: string; category: string | null }

/**
 * Where a record stands, for lists. fix: open, being fixed; check: work sent, waiting at approval level `level` of
 * `levels` (`level_name`); done: closed; cancelled. `sent_back`: how many times the work came back.
 */
export interface QsProgress { step: 'fix' | 'check' | 'done' | 'cancelled'; level: number | null; levels: number | null; level_name: string | null; sent_back: number }

/**
 * Where the issue is, to draw it: the tower (every level, bottom first as the layout lists them) with `level` marked, and
 * that level's pours (`zones`) with `zone` marked. `tower` null when the record names no place in the site layout.
 * `note`: the typed location text.
 */
export interface QsWhere {
  text: string | null;
  note: string | null;
  tower: { id: string; name: string; kind: 'tower' | 'area'; levels: string[] } | null;
  level: string | null;
  zone: string | null;
  zones: string[];
}

/** One row of the register. */
export interface QsCase {
  id: number;
  kind: QsKind;
  number: string;
  status: QsStatus;
  source: QsSource;
  /** The client's own NCR / snag number; only on client records. */
  client_ref: string | null;
  priority: QsPriority;
  site: QsSite;
  location: { location_id: string | null; level: string | null; zone: string | null; text: string | null };
  face: QsFace | null;
  category: string | null;
  /** Sub-type under the category. */
  subcategory: string | null;
  work: string | null;
  severity: QsSeverity | null;
  action_required: string | null;
  /** party_id: a BMS party; contractor_id: a Labour contractor on records raised before parties. */
  agency: { party_id: number | null; contractor_id: number | null; name: string | null } | null;
  raised_by: Ref | null;
  /** Everyone it is assigned to (up to 10, lead first); any one of them answers it. Empty while open. */
  assignees: Ref[];
  /** The lead (first assignee). Null while open: anyone at the site can answer it. */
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
  /** Safety debits: how many lines and their sum (0 on other kinds). */
  debit_count?: number;
  debit_total?: number;
  /** `waiting`: not decided yet; null without debits. */
  debit_status?: QsDebitDecision | 'waiting' | null;
  /** The request for more time waiting for an answer; null when none. */
  time_request?: Pick<QsTimeRequest, 'reason_type' | 'suggested_due' | 'asked_by' | 'asked_at'> | null;
  /** How many times more time was given. */
  extended_count?: number;
  /** Lists only: where it stands (fixing, checking at level n of m, closed). */
  progress?: QsProgress;
  issue_excerpt: string | null;
  /** Link to the first issue photo or video, small. */
  thumb: string | null;
  /** Type of that first item, e.g. 'image/jpeg' or 'video/mp4'. */
  thumb_type: string | null;
  created_at: string;
  updated_at: string;
}

/** Why the work cannot be done in time ("Can't do it now"). */
export type QsBlockReason = 'labour' | 'material' | 'drawing' | 'other_work' | 'access' | 'weather' | 'other';
/** A request for more time. ended: the work was sent, or the record closed, before an answer. */
export interface QsTimeRequest {
  id: number;
  status: 'pending' | 'approved' | 'declined' | 'withdrawn' | 'ended';
  reason_type: QsBlockReason;
  note: string | null;
  photos: QsPhoto[];
  due_before: string | null;
  suggested_due: string;
  asked_by: Ref | null;
  asked_at: string;
  decided_by: Ref | null;
  decided_at: string | null;
  approved_due: string | null;
  decision_note: string | null;
}

export type QsEventType = 'raised' | 'edited' | 'responded' | 'approved' | 'sent_back' | 'closed' | 'reassigned' | 'due_changed' | 'comment' | 'cancelled' | 'withdrawn';
/**
 * One timeline entry, never overwritten. `created_at` = server time; `captured_at` = the phone's time of the step (later
 * than `created_at` never; earlier when it was saved offline and synced later); `geo` = where the phone was. `data`:
 * edited `{fields, changes:{field:{from,to,from_name?,to_name?}, assignees?:{from,to,from_names,to_names}}}`, approved
 * `{level, level_name, input}`, reassigned `{from, from_names, to, to_names, assigned_from(_name), assigned_to(_name)}` (older
 * events only the single lead), due_changed `{from,to}`, sent_back `{due_from,due_to}`, responded/closed costs.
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
  /** The sender corrected this work before it was approved. */
  edited_at?: string;
}
/** One try at fixing it: the work sent, and every decision on it. */
export interface QsRound { round: number; response: QsRoundResponse; decisions: QsDecision[]; outcome: 'pending' | 'approved' | 'sent_back' | 'withdrawn' }

/** fix_close: Fix & close (open) or Close now (waiting for approval), without a separate check. */
/**
 * edit and reassign: only the person who raised it, while open or waiting for approval. withdraw / edit_response: the
 * person who sent the work, while it waits and no level has approved it yet ("Take back my work", "Edit my work":
 * only their work, never the issue).
 */
export interface QsCan { edit: boolean; respond: boolean; close: boolean; send_back: boolean; reassign: boolean; change_due: boolean; comment: boolean; cancel: boolean; fix_close?: boolean; withdraw?: boolean; edit_response?: boolean; /** Raise a safety NCR from this observation. */ raise_ncr?: boolean; /** Debit or Park on a closed record whose debits wait or are parked. */ debit_decide?: boolean; /** "Can't do it now": ask for a new date, answer it, take it back. */ ask_time?: boolean; decide_time?: boolean; withdraw_time?: boolean }
/** A record this one is tied to. */
export interface QsLinkRef { id: number; kind: QsKind; number: string; status: QsStatus }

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
  /** Where the issue is, to draw the tower and pours. */
  where?: QsWhere;
  time_request?: QsTimeRequest | null;
  /** Every request for more time, oldest first. */
  time_requests?: QsTimeRequest[];
  /** Safety debit lines, in order. */
  debits?: QsDebit[];
  /** An observation's NCRs, newest first. */
  ncrs?: QsLinkRef[];
  /** The observation this NCR was raised from. */
  raised_from?: QsLinkRef | null;
}

export interface QsListQuery {
  kind: QsKind;
  view?: QsView;
  /** blocked: open, with a request for more time waiting. */
  status?: QsStatus | 'active' | 'blocked';
  overdue?: boolean;
  site_id?: number | null;
  party_id?: number | null;
  location_id?: string | null;
  category?: string | null;
  subcategory?: string | null;
  source?: QsSource | null;
  priority?: QsPriority | null;
  assignee_id?: number | null;
  from?: string;
  to?: string;
  /** Also searches the client's number. */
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
/** One item of a list raised together (`POST /cases/batch`). */
export interface QsRaiseResult { client_uuid: string; ok: boolean; id?: number; number?: string; message?: string; errors?: Record<string, string> }

export interface QsIssueInput {
  kind?: QsKind;
  site_id?: number;
  location_id?: string | null;
  level?: string | null;
  zone?: string | null;
  location_text?: string | null;
  source?: QsSource;
  client_ref?: string | null;
  priority?: QsPriority;
  face?: QsFace | null;
  category?: string | null;
  subcategory?: string | null;
  work?: string | null;
  severity?: QsSeverity | null;
  action_required?: string | null;
  party_id?: number | null;
  agency_name?: string | null;
  /** Up to 10, lead first. Empty: open, anyone at the site can answer it; whoever answers becomes the lead. */
  assignees: number[];
  issue_date?: string | null;
  due_date: string;
  issue_text: string;
  issue_photos: QsPhoto[];
  extra_values?: Values;
  client_uuid?: string;
  /** Safety kinds with the debit field on. Edit: the whole list replaces it; left out keeps it. */
  debits?: QsDebitInput[];
}

/** `source`: the whole dashboard for our team's records or the client's. */
export interface QsDashboardQuery { kind?: QsKind | null; domain?: QsPart | null; site_id?: number | null; from?: string; to?: string; source?: QsSource | null }
/** Open records by age since the issue date: 0–3, 4–7, 8–15 and over 15 days. */
export interface QsAgeing { d0_3: number; d4_7: number; d8_15: number; d15_plus: number }
/** One row of a breakdown; `open_internal` / `open_client` and `ageing` count the open ones. */
export interface QsDashGroup { name: string; raised: number; open: number; overdue: number; closed: number; cost: number; open_internal: number; open_client: number; ageing: QsAgeing }
/** A type and sub-type raised at least twice: how many open, from the client, at how many towers, last raised. */
/** The same kind, type and sub-type raised twice or more. A place is a tower, or the site for a record with no tower. */
export interface QsRepeat {
  kind: QsKind; category: string; subcategory: string | null; raised: number; open: number; client: number;
  /** Number of places and sites it was raised at; the most raised at one place. */
  towers: number; sites: number; same_place: number;
  /** Each place with its count, most first. */
  places: { name: string; raised: number; open: number }[];
  last_date: string | null;
}
/** The same issue raised twice or more at one place (tower, or site when the record has no tower). */
export interface QsHotspot {
  place: string; kind: QsKind; category: string; subcategory: string | null; raised: number; open: number; client: number;
  first_date: string | null; last_date: string | null; numbers: string[];
}
export interface QsDashboard {
  /** responded: fixed and waiting for approval; responded_overdue: those of them past the due date (also in overdue). */
  tiles: { raised: number; open: number; responded: number; closed: number; overdue: number; responded_overdue?: number; avg_close_days: number | null; on_time_pct: number | null; total_cost: number; closed_direct?: number; debit_total?: number };
  /** Always internal then client. */
  by_source: QsDashGroup[];
  /** Always low, medium, high, critical. */
  by_priority: QsDashGroup[];
  by_agency: QsDashGroup[];
  /** Tower-wise. */
  by_location: QsDashGroup[];
  by_category: { name: string; raised: number; open: number; closed: number; subcategories: { name: string | null; raised: number; open: number }[] }[];
  repeats: QsRepeat[];
  hotspots: QsHotspot[];
  ageing: QsAgeing;
  ageing_by_source: Record<QsSource, QsAgeing>;
  trend: { week: string; raised: number; closed: number }[];
  /** Safety debits of live records; null when the dashboard has no Safety kind. */
  debits?: QsDashDebits | null;
  /** What delays the work, from the requests for more time. */
  delays?: QsDashDelays;
}

/** days: how many days the approved requests moved due dates by. */
export interface QsDashDelays { asked: number; waiting: number; extended: number; days: number; by_reason: { reason_type: QsBlockReason; asked: number; waiting: number; extended: number; days: number }[] }

export interface QsDashDebits {
  total: number;
  /** Records with at least one debit. */
  records: number;
  /** Held, and not decided yet: not in the totals. */
  parked?: { amount: number; records: number };
  waiting?: { amount: number; records: number };
  by_contractor: { contractor_id: number; name: string; amount: number; records: number; labourers: number }[];
  /** At most 20, most first. */
  top_labourers: { labourer_id: number; name: string; code: string | null; contractor: string; amount: number; records: number }[];
}

/** GET /settings: lists and forms per kind (`defaults` = the forms as shipped, fully merged, for "Reset to default"). */
export interface QsSettings {
  lists: Record<QsKind, QsLists>;
  forms: Record<QsKind, QsForm>;
  defaults: Record<QsKind, QsForm>;
  can: { manage: Record<QsKind, boolean>; parts: QsPartRights };
}
/** PUT /settings/forms/:kind. What is left out keeps its default. */
export interface QsFormBody {
  fields?: Partial<Record<QsFieldKey, Partial<QsFormField>>>;
  media?: Partial<Pick<QsFormMedia, 'video' | 'camera_only' | 'max_files' | 'issue_required' | 'response_required'>>;
  due_days?: number | null;
  due_by_priority?: Record<QsPriority, number> | null;
  gps?: QsGps;
  direct_close?: boolean;
  /** Safety kinds: saved for every Safety kind at once. */
  debit_lists?: QsDebitLists;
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
/** Only the kinds the person manages (`kinds`) are in `people` and `approvals`. */
export interface QsSiteSettings { site: QsSite; kinds: QsKind[]; people: Partial<QsSitePeople>; approvals: Partial<QsSiteLevels>; roles: Ref[] }
/** Only the kinds sent change. */
export interface QsSiteSettingsBody {
  people: Partial<Record<QsKind, { assignee_id: number | null }>>;
  approvals: Partial<Record<QsKind, { levels: { name: string; who: QsLevelWho; employee_ids?: number[]; role_id?: number | null; all_must_approve?: boolean; min_cost?: number | null; severities?: QsSeverity[] }[] }>>;
}
