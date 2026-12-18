import { apiClient } from '@/lib/apiClient';
import type { ExportJobDto } from '@/features/downloads/types/downloads.dto';
import type {
  DaysResponseDto,
  LiveBoardDto,
  PolicySchemaDto,
  TimelineDto,
  TrackedEmployeesResponseDto,
  TrackingFilters,
  TrackingPolicyDto,
  TrackingState,
  TripDto,
  TripsResponseDto,
} from '../types/tracking.dto';

const auth = { withAuth: true } as const;

const filterParams = (f: TrackingFilters = {}) => ({
  subOrgId: f.subOrgId ?? undefined,
  department_id: f.departmentId ?? undefined,
  role_id: f.roleId ?? undefined,
  site_id: f.siteId ?? undefined,
  policy_id: f.policyId ?? undefined,
});

export function getLiveBoard(filters: TrackingFilters, states: TrackingState[], signal?: AbortSignal) {
  return apiClient.get<LiveBoardDto>('/tracking/live', { ...filterParams(filters), state: states.length ? states.join(',') : undefined }, { ...auth, signal });
}

/** `roads`: also return the moving stretches snapped to roads (Google; only for the Google map). */
export function getTimeline(employeeId: number, date: string, signal?: AbortSignal, roads = false) {
  return apiClient.get<TimelineDto>(`/tracking/employees/${employeeId}/days/${date}`, roads ? { roads: '1' } : undefined, { ...auth, signal });
}

export function getDays(date: string, filters: TrackingFilters, page: number, pageSize: number, signal?: AbortSignal, q?: string) {
  return apiClient.get<DaysResponseDto>('/tracking/days', { date, ...filterParams(filters), q: q || undefined, limit: pageSize, offset: (page - 1) * pageSize }, { ...auth, signal });
}

export function listPolicies(subOrgId?: number | null, includeArchived = false) {
  return apiClient.get<{ policies: TrackingPolicyDto[] }>('/tracking/policies', { subOrgId: subOrgId ?? undefined, archived: includeArchived ? '1' : undefined }, auth);
}

export function getPolicy(id: number) {
  return apiClient.get<TrackingPolicyDto>(`/tracking/policies/${id}`, undefined, auth);
}

export function getPolicySchema() {
  return apiClient.get<PolicySchemaDto>('/tracking/policies/schema', undefined, auth);
}

interface PolicyInput {
  name: string;
  description?: string | null;
  config?: Record<string, unknown>;
  isDefault?: boolean;
  subOrganizationId?: number | null;
  /** Stored with the new revision (update only). */
  changeNote?: string;
}

const policyBody = (i: PolicyInput) => ({ name: i.name, description: i.description ?? null, config: i.config, is_default: i.isDefault, sub_organization_id: i.subOrganizationId ?? null, change_note: i.changeNote || undefined });

export function createPolicy(input: PolicyInput) {
  return apiClient.post<TrackingPolicyDto>('/tracking/policies', policyBody(input), auth);
}

export function updatePolicy(id: number, input: PolicyInput) {
  return apiClient.put<TrackingPolicyDto>(`/tracking/policies/${id}`, policyBody(input), auth);
}

export function archivePolicy(id: number) {
  return apiClient.post<TrackingPolicyDto>(`/tracking/policies/${id}/archive`, {}, auth);
}

export function restorePolicy(id: number) {
  return apiClient.post<TrackingPolicyDto>(`/tracking/policies/${id}/restore`, {}, auth);
}

export function deletePolicy(id: number) {
  return apiClient.delete<{ success: boolean }>(`/tracking/policies/${id}`, auth);
}

export function listTrackedEmployees(params: { filters: TrackingFilters; search?: string; enabled?: boolean | null; page: number; pageSize: number }) {
  return apiClient.get<TrackedEmployeesResponseDto>(
    '/tracking/employees',
    { ...filterParams(params.filters), search: params.search || undefined, enabled: params.enabled === null || params.enabled === undefined ? undefined : params.enabled ? '1' : '0', limit: params.pageSize, offset: (params.page - 1) * params.pageSize },
    auth
  );
}

/**
 * Omitted `enabled` / `policyId` leave that part unchanged; `policyId: null` moves the employees to the
 * default policy. Disabling never touches the policy, unassigning never touches `enabled`.
 */
export function setTracking(input: { employeeIds: number[]; enabled?: boolean; policyId?: number | null }) {
  const body: Record<string, unknown> = { employee_ids: input.employeeIds };
  if (input.enabled !== undefined) body.enabled = input.enabled;
  if (input.policyId !== undefined) body.policy_id = input.policyId;
  return apiClient.put<{ updated: number }>('/tracking/employees', body, auth);
}

export function listTrips(params: { status?: string; from?: string; to?: string; q?: string; page: number; pageSize: number }, signal?: AbortSignal) {
  return apiClient.get<TripsResponseDto>(
    '/tracking/trips',
    { status: params.status || undefined, from: params.from || undefined, to: params.to || undefined, q: params.q || undefined, limit: params.pageSize, offset: (params.page - 1) * params.pageSize },
    { ...auth, signal }
  );
}

export function getTrip(id: number) {
  return apiClient.get<TripDto>(`/tracking/trips/${id}`, undefined, auth);
}

export function adjustTrip(id: number, km: number, note?: string) {
  return apiClient.put<TripDto>(`/tracking/trips/${id}/adjust`, { km, note: note || null }, auth);
}

export interface TrackingPlaceDto {
  /** Sites positive, other locations negative (as everywhere in tracking). */
  id: number;
  name: string;
  kind: 'site' | 'other';
}

export function listTrackingPlaces() {
  return apiClient.get<{ places: TrackingPlaceDto[] }>('/tracking/places', undefined, auth);
}

export interface TrackingReportRequest {
  view: 'map' | 'timeline';
  date: string;
  subOrgId?: number | null;
  departmentId?: number | null;
  placeId?: number | null;
  employeeId?: number | null;
}

/** Queues the location report PDF; it appears in the Download Centre. */
export function requestTrackingReport(body: TrackingReportRequest) {
  return apiClient.post<ExportJobDto>('/exports/tracking-report', body, auth);
}
