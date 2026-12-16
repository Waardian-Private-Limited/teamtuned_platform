import { apiClient } from '@/lib/apiClient';

const auth = { withAuth: true };

/**
 * One tower or area of a site. `levels` = floors / slabs, `zones` = pours or zones inside a level (optional).
 * The id never changes when the name does. Owned by the sites module, read by DPR, BMS and others.
 */
export interface SiteLocation {
  id: string;
  name: string;
  kind: 'tower' | 'area';
  levels: string[];
  zones?: string[];
  /** Levels poured differently (raft, podium, terrace…): their own pour list. Other levels use `zones`. */
  level_zones?: Record<string, string[]>;
  start_on?: string | null;
  end_on?: string | null;
}

/** The pours of one level: its own list when it has one, else the location's. */
export const zonesFor = (loc: Pick<SiteLocation, 'zones' | 'level_zones'> | null | undefined, level?: string | null): string[] => {
  if (!loc) return [];
  const own = level ? loc.level_zones?.[level] : undefined;
  return own && own.length ? own : loc.zones || [];
};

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
