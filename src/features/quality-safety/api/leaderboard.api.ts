import { apiClient } from '@/lib/apiClient';
import type { QsPart } from '../types/qs.types';
import type { Leaderboard, LbPeriod, LbSettings, LbSettingsAnswer } from '../types/leaderboard.types';

const B = '/data-collection/cases';
const auth = { withAuth: true };

/** `site`: a site id, 'all', or null for the person's own site. */
export const leaderboard = (part: QsPart, period: LbPeriod, site: number | 'all' | null) =>
  apiClient.get<Leaderboard>(`${B}/leaderboard`, { part, period, ...(site === 'all' ? { scope: 'all' } : site ? { site_id: site } : {}) }, auth);
export const leaderboardSettings = () => apiClient.get<LbSettingsAnswer>(`${B}/settings/leaderboard`, undefined, auth);
export const saveLeaderboardSettings = (body: LbSettings) => apiClient.put<LbSettingsAnswer>(`${B}/settings/leaderboard`, body, auth);
