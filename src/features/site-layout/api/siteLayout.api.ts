import { apiClient } from '@/lib/apiClient';

const auth = { withAuth: true };

/**
 * One tower or area of a site. `levels` = floors / slabs, `zones` = pours or zones inside a level (optional).
 * The id never changes when the name does. Owned by the sites module, read by DPR, Quality & Safety and others.
 */
export interface SiteLocation {
  id: string;
  name: string;
  kind: 'tower' | 'area';
  levels: string[];
  zones?: string[];
  start_on?: string | null;
  end_on?: string | null;
}

export interface SiteLayoutResult {
  site: { id: number; name: string; code: string | null };
  layout: { locations: SiteLocation[]; updated_at: string | null };
  can_edit: boolean;
}

export interface LevelCounts { basements?: number; plinths?: number; slabs?: number; terraces?: number }

export const getLayout = (siteId: number) => apiClient.get<SiteLayoutResult>(`/sites/${siteId}/layout`, undefined, auth);
export const saveLayout = (siteId: number, locations: SiteLocation[]) => apiClient.put<SiteLayoutResult>(`/sites/${siteId}/layout`, { locations }, auth);
/** Levels for a tower from counts: B1…, Plinth, Slab 1…, Terrace. */
export const levelsFromCounts = (counts: LevelCounts) => apiClient.post<{ levels: string[] }>('/sites/layout/levels', counts, auth);
