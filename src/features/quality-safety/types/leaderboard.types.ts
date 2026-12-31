import type { QsPart, Ref } from './qs.types';

export type LbPeriod = 'day' | 'week' | 'month';
export interface LbSettings { enabled: boolean; visible_to: 'everyone' | 'managers'; all_sites: boolean; targets: Record<QsPart, number> }
/** `parts`: the boards this person may open (none: no trophy anywhere). */
export interface LbSettingsAnswer { settings: LbSettings; parts: QsPart[]; can: { manage: boolean } }

export interface LbRaiser { id: number; rank: number; points: number; raised: number; name: string; photo_url: string | null; is_me: boolean }
export interface LbCompleter { id: number; rank: number; points: number; done: number; early: number; on_time: number; late: number; sent_back: number; overdue: number; name: string; photo_url: string | null; is_me: boolean }
/** My place. `next`: how many more issues (or on-time jobs) pass the place above; rank null = get on the board; null = first. */
export type LbMe<T> = Partial<Omit<T, 'rank'>> & { id: number; points: number; rank: number | null; next: { rank: number | null; need: number } | null };
export type LbReason = 'low_reporting' | 'no_work' | 'serious_incident';
export interface LbSite {
  id: number; name: string; is_mine: boolean; rank: number | null; score: number | null; reason?: LbReason;
  parts?: { on_time: number; reporting: number; first_time: number; no_repeat: number };
  raised: number; target: number; done: number; on_time: number; first_time: number; repeated: number; overdue: number;
}
export interface Leaderboard {
  parts: QsPart[]; part: QsPart; period: LbPeriod; from: string; to: string;
  /** Null: every site together. */
  site_id: number | null; sites_pick: Ref[]; all_sites: boolean;
  raisers: { items: LbRaiser[]; me: LbMe<LbRaiser> | null };
  completers: { items: LbCompleter[]; me: LbMe<LbCompleter> | null };
  /** Null for a single day, or when sites are not compared. */
  sites: { ranked: LbSite[]; not_ranked: LbSite[]; target: number } | null;
}
