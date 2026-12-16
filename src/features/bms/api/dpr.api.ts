import { apiClient } from '@/lib/apiClient';
import type { QsApproval } from '@/features/quality-safety/types/qs.types';
import { saveBlob } from '@/features/quality-safety/utils/qs.utils';
import type { BmsFile } from './inspections.api';
import type { Ref } from './setup.api';

// Contract: teamtuned_backend/docs/BMS_DPR_API.md (phase 9: the new daily progress report). Base /api/v1/bms. Needs
// BMS_FEATURE. One report per site per day, sent for approval (type bms_dpr); approved = locked, later corrections are
// addenda. Errors: 400 VALIDATION_FAILED with details.errors keyed like `work_done.0.quantity`, `photos`, `date`.
// Files go through /bms/inspections/attachments (the BMS upload flow). The old DPR (/api/v1/dpr) is separate.

// ---------- settings and sites

export type DprSection = 'work_done' | 'planned' | 'machinery' | 'weather' | 'hindrances' | 'visitors' | 'remarks';
export const DPR_SECTIONS: DprSection[] = ['work_done', 'planned', 'machinery', 'weather', 'hindrances', 'visitors', 'remarks'];

/** A section that is off is not shown, not saved and never required. */
export interface SectionRule { on: boolean; required: boolean }

export interface DprSettings {
  sections: Record<DprSection, SectionRule>;
  /** 0 to 20. */
  min_photos: number;
  /** 0 to 7: a report can be started for today or this many days back. */
  backdate_days: number;
  /** HH:MM, org time. */
  submit_by: string;
  /** After submit_by, when nothing is sent, the reminder goes out (0 to 600). */
  remind_after_minutes: number;
  /** Work not in a workflow. */
  activities: string[];
  machinery: string[];
  /** Keep `Other`: it asks for a note. */
  hindrance_reasons: string[];
  units: string[];
}

export interface DprSite { site_id: number; name: string; code: string | null; starts_on: string; active: boolean; last_reminded_on: string | null }

export interface DprSettingsResult { settings: DprSettings; defaults: DprSettings; sites: DprSite[]; can: { setup: boolean } }

// ---------- report parts

export interface DprPlace { id: string; name: string; levels: { name: string; zones: string[] }[] }
export interface DprBoqItem { id: number; code: string | null; description: string; unit: string }
export interface DprPicks { places: DprPlace[]; stages: Ref[]; boq: DprBoqItem[]; parties: Ref[] }

/**
 * A work line (work done or planned). The work is one of: a workflow stage (`stage_id`), a BOQ item (`boq_item_id`; then
 * a quantity is needed and the unit comes from the item), or text from `activities` (`activity`, plus a unit from `units`
 * when a quantity is given). The server fills `activity` with the work's name and, on the detail, `place`.
 */
export interface DprLine {
  location_id: string | null;
  level?: string | null;
  zone?: string | null;
  stage_id?: number | null;
  boq_item_id?: number | null;
  activity?: string | null;
  quantity?: number | null;
  unit?: string | null;
  note?: string | null;
  /** Detail only: "Tower A · Slab 1". */
  place?: string | null;
}

export interface DprMachine { name: string; count: number; hours: number | null; idle: boolean }
export type DprSky = 'sunny' | 'cloudy' | 'rain';
export interface DprWeather { sky: DprSky; rain_hours: number | null }
export interface DprHindrance {
  reason: string;
  party_id: number | null;
  hours: number | null;
  location_id: string | null;
  note: string | null;
  /** Detail only. */
  place?: string | null;
  /** Detail only: the party's name. */
  party?: string | null;
}
export type DprVisitorWho = 'client' | 'pmc' | 'consultant' | 'government' | 'other';
export interface DprVisitor { who: DprVisitorWho; name: string | null; note: string | null }

export interface DprData {
  work_done?: DprLine[];
  planned?: DprLine[];
  machinery?: DprMachine[];
  weather?: DprWeather | null;
  hindrances?: DprHindrance[];
  visitors?: DprVisitor[];
  remarks?: string | null;
  /** Archived reports (copied from the old DPR): the old progress and billing data, by kind. */
  legacy?: Record<string, unknown>;
}

/** The day's records. An archived report's `auto` is `{ legacy: true, pours, concrete_m3 }`. */
export interface DprAuto {
  pours?: { number?: string; location_id: string | null; level: string | null; zone?: string | null; grade?: string; m3: number; planned_m3?: number; status?: string }[];
  inspections?: { raised: number; approved: number; sent_back: number };
  records?: { ncr?: { raised: number; closed: number }; safety?: { raised: number; closed: number } } & Record<string, { raised: number; closed: number } | undefined>;
  materials?: { kind: 'inward' | string; name: string; unit: string | null; quantity: number }[];
  permits?: { number: string; type: string; status: string; valid_from: string | null; valid_to: string | null }[];
  toolbox?: { talks: number; people: number };
  labour?: { total: number; by_contractor: { name: string; count: number }[] };
  /** null when attendance is not used. */
  staff_present?: number | null;
  legacy?: boolean;
  concrete_m3?: number;
}

/** A month target with today's quantity, the month so far (including today) and the %. */
export interface DprTarget {
  location_id: string;
  level: string | null;
  /** `s:<stage id>`, `b:<BOQ item id>` or `t:<activity in lower case>`. */
  activity_key: string;
  /** Both null for a text activity. */
  stage_id?: number | null;
  boq_item_id?: number | null;
  activity: string;
  quantity: number;
  unit: string | null;
  today: number;
  done: number;
  pct: number | null;
  /** On the targets page. */
  place?: string;
}

export type DprStatus = 'draft' | 'submitted' | 'approved' | 'archived';
export interface Person { id: number; name: string | null }

export interface DprAddendum { id: number; note: string; data: Partial<DprData> | null; photos: BmsFile[]; created_by: Person | null; created_at: string | null }

export interface DprCan { edit: boolean; submit: boolean; approve: boolean; send_back: boolean; addendum: boolean }

export interface DprReport {
  id: number;
  number: string;
  site: { id: number; name: string; code?: string | null };
  site_id: number;
  report_date: string;
  status: DprStatus;
  data: DprData;
  photos: BmsFile[];
  auto: DprAuto | null;
  /** True while a draft: `auto` is read fresh each time. Once sent, `auto` stays as it was at sending. */
  auto_live: boolean;
  created_by: Person | null;
  submitted_by: Person | null;
  submitted_at: string | null;
  approved_at: string | null;
  sent_back_count: number;
  /** `legacy`: copied from the old DPR (read only). */
  source: 'new' | 'legacy';
  created_at?: string | null;
  updated_at?: string | null;
  addenda: DprAddendum[];
  targets: DprTarget[];
  approval: QsApproval | null;
  can: DprCan;
  /** The current settings: which sections show and which are required. */
  sections: Record<DprSection, SectionRule>;
  min_photos: number;
}

// ---------- the form

export interface DprForm {
  site: { id: number; name: string; code: string | null };
  date: string;
  starts_on: string;
  /** Why a report cannot be started for that date (future, too far back, before the start); null when allowed. */
  blocked: string | null;
  report: DprReport | null;
  auto: DprAuto;
  settings: DprSettings;
  picks: DprPicks;
  /** The last report in the 7 days before: for "Same as yesterday". */
  yesterday: { date: string; planned: DprLine[]; machinery: DprMachine[] } | null;
  targets: DprTarget[];
}

export interface DprSaveBody {
  site_id: number;
  date: string;
  client_uuid?: string;
  work_done?: DprLine[];
  planned?: DprLine[];
  machinery?: DprMachine[];
  weather?: DprWeather | null;
  hindrances?: DprHindrance[];
  visitors?: DprVisitor[];
  remarks?: string | null;
  photos: BmsFile[];
}

export interface AddendumBody { note: string; data?: Partial<DprData> | null; photos?: BmsFile[] }

// ---------- lists

export interface DprListItem extends Omit<DprReport, 'data' | 'auto' | 'auto_live' | 'addenda' | 'targets' | 'approval' | 'can' | 'sections' | 'min_photos'> { legacy_id?: number | null }
export interface DprQuery { site_id?: number | null; from?: string | null; to?: string | null; status?: DprStatus | null; page?: number; page_size?: number }
export interface DprList { items: DprListItem[]; total: number; page: number; page_size: number; can: { fill: boolean } }

export type DayState = 'missing' | 'draft' | 'submitted' | 'approved' | 'archived' | 'not_started' | 'future';
export interface DprCalendar {
  site: { id: number; name: string };
  month: string;
  starts_on: string | null;
  active: boolean;
  days: { date: string; state: DayState; id: number | null }[];
  can: { fill: boolean };
}

/** Sent and approved reports only. Machine hours are hours × count. */
export interface DprSummary {
  site?: { id: number; name: string };
  from?: string;
  to?: string;
  days: number;
  filed: number;
  missing: string[];
  work: { activity: string; unit: string | null; quantity: number; days: number }[];
  machinery: { name: string; days: number; hours: number; max_count: number; idle_days: number }[];
  hindrances: { reason: string; times: number; hours: number }[];
  hindrance_hours_by_party: { party_id: number; party: string | null; hours: number }[];
  rain_days: number;
  rain_hours: number;
  pours: number;
  m3: number;
  avg_labour: number | null;
}

export interface HindranceRow { date: string; report_id: number; reason: string; hours: number | null; party: string | null; place: string | null; note: string | null }
export interface HindranceList { site?: { id: number; name: string }; from?: string; to?: string; items: HindranceRow[] }

// ---------- targets

export interface DprTargetsResult {
  site?: { id: number; name: string };
  month: string;
  targets: DprTarget[];
  picks: DprPicks;
  units: string[];
  can: { edit: boolean };
}
/** One of stage_id, boq_item_id or activity names the work. The unit of a BOQ item comes from the item. */
export interface TargetBody { location_id: string; level?: string | null; stage_id?: number | null; boq_item_id?: number | null; activity?: string | null; quantity: number; unit?: string | null }

const B = '/bms/dpr';
const auth = { withAuth: true };
type Query = Record<string, string | number | boolean | null | undefined>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Query;

// settings and sites
export const settings = () => apiClient.get<DprSettingsResult>(`${B}/settings`, undefined, auth);
/** Setup only. Errors `min_photos`, `submit_by`, `remind_after_minutes`, `backdate_days`, `hindrance_reasons`, `units`. */
export const saveSettings = (body: DprSettings) => apiClient.put<DprSettingsResult>(`${B}/settings`, body, auth);
/** Puts a site on the new DPR from `starts_on` (setup only). Days before it are never "missing". */
export const saveSite = (siteId: number, body: { starts_on: string; active: boolean }) => apiClient.put<DprSettingsResult>(`${B}/sites/${siteId}`, body, auth);

// the form, save, send, decide
export const form = (siteId: number, date?: string | null) => apiClient.get<DprForm>(`${B}/form`, clean({ site_id: siteId, date }), auth);
/** Saves the draft for a site and day (creates it the first time). A sent day is refused (`date`). */
export const save = (body: DprSaveBody) => apiClient.put<DprReport>(B, body, auth);
export const report = (id: number) => apiClient.get<DprReport>(`${B}/${id}`, undefined, auth);
/** Checks the required sections (errors keyed by section) and `photos`, then starts the approval. */
export const submit = (id: number) => apiClient.post<DprReport>(`${B}/${id}/submit`, {}, auth);
export const approve = (id: number, note?: string | null) => apiClient.post<DprReport>(`${B}/${id}/approve`, { note: note || null }, auth);
/** The report becomes a draft again. */
export const sendBack = (id: number, reason: string) => apiClient.post<DprReport>(`${B}/${id}/send-back`, { reason }, auth);
/** A correction to a sent or approved report from the last 30 days. Errors `note`, `photos`, `data.<section>…`. */
export const addAddendum = (id: number, body: AddendumBody) => apiClient.post<DprReport>(`${B}/${id}/addenda`, body, auth);

// lists
export const list = (q: DprQuery) => apiClient.get<DprList>(B, clean({ ...q }), auth);
export const calendar = (siteId: number, month?: string | null) => apiClient.get<DprCalendar>(`${B}/calendar`, clean({ site_id: siteId, month }), auth);
export const summary = (q: { site_id: number; from?: string | null; to?: string | null }) => apiClient.get<DprSummary>(`${B}/summary`, clean({ ...q }), auth);
export const hindrances = (q: { site_id: number; from?: string | null; to?: string | null; reason?: string | null }) => apiClient.get<HindranceList>(`${B}/hindrances`, clean({ ...q }), auth);

// targets
export const targets = (siteId: number, month?: string | null) => apiClient.get<DprTargetsResult>(`${B}/targets`, clean({ site_id: siteId, month }), auth);
/** Replaces the month's targets (setup or BMS_DPR_APPROVE). Errors `targets.<i>.<field>`, `month`. */
export const saveTargets = (body: { site_id: number; month: string; targets: TargetBody[] }) => apiClient.put<DprTargetsResult>(`${B}/targets`, body, auth);

/** The day's PDF, saved as `<number>.pdf`. */
export async function downloadPdf(id: number, number: string) {
  const blob = await apiClient<Blob>(`${B}/${id}/pdf`, { ...auth, responseType: 'blob' });
  saveBlob(blob, `${number.replace(/[^A-Za-z0-9-]+/g, '-').replace(/-+$/, '') || 'daily-report'}.pdf`);
}
