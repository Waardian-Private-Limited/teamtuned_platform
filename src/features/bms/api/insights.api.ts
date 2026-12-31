import { apiClient } from '@/lib/apiClient';
import type { PartyTag } from './parties.api';

// Contract: teamtuned_backend/docs/BMS_INSIGHTS_API.md (dashboard, party scorecards, level cycle times, progress curve).
// Base /api/v1/bms. Needs BMS_FEATURE. Read only. A section the caller may not see is null; `can` says which are shown.
// `from` / `to` are org dates (YYYY-MM-DD): the default is the last 30 days, the longest period one year.

export interface Period { from: string; to: string }
export interface NameCount { name: string; count: number }
/** Which sections the caller may see. */
export interface InsightsCan { quality: boolean; safety: boolean; money: boolean }

/** Ageing of open records, as of today. */
export interface CaseAgeing { d0_3: number; d4_7: number; d8_15: number; d15_plus: number }
/** NCR, snag, safety observation or incident counts. Raised / closed use the period; open / overdue are as of today. */
export interface CaseStats { open: number; overdue: number; raised: number; closed: number; avg_close_days: number | null; ageing: CaseAgeing }

export interface DashboardSite { id: number; name: string; code: string | null; /** Null past the first 30 sites (pick a site to see it). */ pct: number | null }

export interface DashboardInspections {
  /** As of today. */
  waiting: { total: number; open: number; submitted: number; signoff: number };
  raised: number;
  approved: number;
  rejected: number;
  sent_back: number;
  first_time_right_pct: number | null;
  avg_hours_to_approve: number | null;
  waiting_by_party: NameCount[];
  waiting_by_place: NameCount[];
}

export interface DashboardConcrete {
  pours: number;
  m3: number;
  on_hold: number;
  cube_results: number;
  cube_failed: number;
  cube_pass_pct: number | null;
  curing_complete_pct: number | null;
}

export interface DashboardSafety {
  observations: CaseStats;
  ncr: CaseStats;
  incidents: CaseStats & { by_category: NameCount[] };
  /** Days since the last Lost time injury or Fatal; null when there has never been one. */
  days_since_serious_incident: number | null;
  permits: { waiting: number; active: number; expired_open: number };
  toolbox: { talks: number; people: number };
  documents: { expiring: number; expired: number };
}

export interface MoneyAgeing { d0_30: number; d31_60: number; d61_90: number; d90_plus: number }
/** Approved, certified and paid bills. `waiting` is submitted bills; `due` is net less payments. */
export interface MoneySide {
  bills: number; waiting: number; gross: number; net: number; paid: number; due: number; retention_left: number; ageing: MoneyAgeing;
}

export interface Dashboard {
  period: Period;
  sites: DashboardSite[];
  inspections: DashboardInspections | null;
  concrete: DashboardConcrete | null;
  quality: { ncr: CaseStats; snag: CaseStats } | null;
  safety: DashboardSafety | null;
  money: { receivable: MoneySide; payable: MoneySide } | null;
  can: InsightsCan;
}

export interface PartyScore {
  id: number;
  name: string;
  tags: PartyTag[];
  inspections: number;
  approved: number;
  first_time_right_pct: number | null;
  sent_back: number;
  avg_hours_to_approve: number | null;
  /** NCR / snag counts are 0 without a Quality right; observations / incidents 0 without a Safety right. */
  ncr: number;
  ncr_open: number;
  ncr_overdue: number;
  ncr_avg_close_days: number | null;
  snags: number;
  observations: number;
  safety_ncrs: number;
  incidents: number;
  /** Only with money rights: material recoveries charged and not waived. */
  recoveries?: number;
}
export interface Scorecards { period: Period; parties: PartyScore[]; can: InsightsCan }

export interface CycleLevel {
  place: string;
  pct: number;
  started: string;
  finished: string | null;
  /** Days so far for a level still in progress. */
  days: number;
  done: boolean;
}
export interface CycleTimes { site: { id: number; name: string; code: string | null }; levels: CycleLevel[]; avg_days_done: number | null }

/** Site % at each week end (Sunday) and on `to`, actual progress only. */
export interface ProgressCurve { site: { id: number; name: string }; points: { date: string; pct: number }[] }

export interface InsightsQuery { site_id?: number | null; from?: string | null; to?: string | null }

const B = '/bms';
const auth = { withAuth: true };
type Query = Record<string, string | number | boolean | null | undefined>;
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Query;

export const dashboard = (q: InsightsQuery) => apiClient.get<Dashboard>(`${B}/dashboard`, clean({ ...q }), auth);
export const scorecards = (q: InsightsQuery & { tag?: PartyTag | null }) => apiClient.get<Scorecards>(`${B}/scorecards`, clean({ ...q }), auth);
export const cycleTimes = (siteId: number) => apiClient.get<CycleTimes>(`${B}/cycle-times`, { site_id: siteId }, auth);
export const progressCurve = (q: InsightsQuery & { site_id: number }) => apiClient.get<ProgressCurve>(`${B}/progress/curve`, clean({ ...q }), auth);
