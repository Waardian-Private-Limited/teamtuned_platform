import { apiClient } from '@/lib/apiClient';

// Contract: teamtuned_backend/docs/BMS_COMMERCIAL_API.md (progress grid). Base /api/v1/bms. Needs BMS_FEATURE.

export interface ProgressLevel {
  /** Null: an area without levels (one row). */
  level: string | null;
  pct: number;
  workflows: { id: number; name: string; pct: number; reached: string | null }[];
  poured_m3?: number | null;
  /** Only when the grid is `commercial`. */
  concrete?: { estimate_m3: number | null; actual_m3: number | null; diff_m3: number | null } | null;
}
export interface ProgressTower { id: string; name: string; kind: string; pct: number; levels: ProgressLevel[] }
export interface ProgressGrid {
  site: { id: number; name: string; code: string | null };
  pct: number;
  /** The org has BMS Commercial and the person can see the BOQ: concrete figures are added. */
  commercial: boolean;
  workflows: { id: number; name: string; stages: { id: number; name: string; weight: number | null }[] }[];
  towers: ProgressTower[];
}

export const grid = (siteId: number) => apiClient.get<ProgressGrid>('/bms/progress', { site_id: siteId }, { withAuth: true });
