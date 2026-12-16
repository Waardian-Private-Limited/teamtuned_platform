import { apiClient } from '@/lib/apiClient';

const auth = { withAuth: true };

/** pins: a page as its href, a category as `group:<nav group id>` (see utils/nav-pins.ts). */
export interface NavPinsDto {
  area: string;
  pins: string[];
}

export function getNavPins(area: string) {
  return apiClient.get<NavPinsDto>('/me/nav-pins', { area }, auth);
}

export function saveNavPins(area: string, pins: string[]) {
  return apiClient.put<NavPinsDto>('/me/nav-pins', { area, pins }, auth);
}
