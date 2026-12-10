import { apiClient } from '@/lib/apiClient';
import type {
  Catalog, Coverage, Delegation, EmployeeRef, Flow, FlowInput, Lookups, Preview, RequestDetail,
} from '../types/approvals';

const auth = { withAuth: true };

export const getPunchImage = (requestId: number, punchId: number, signal?: AbortSignal) =>
  apiClient.get<{ url: string }>(`/approvals/requests/${requestId}/punches/${punchId}/image`, undefined, { ...auth, signal });

export const getCatalog = () => apiClient.get<Catalog>('/approvals/request-types', undefined, auth);
export const getLookups = () => apiClient.get<Lookups>('/approvals/lookups', undefined, auth);
export const searchEmployees = (search: string) => apiClient.get<EmployeeRef[]>('/approvals/employees', { search }, auth);

export const listFlows = (requestType: string, subOrgId?: number | null) =>
  apiClient.get<Flow[]>('/approvals/flows', { requestType, subOrgId: subOrgId ?? undefined }, auth);
export const createFlow = (body: FlowInput) => apiClient.post<Flow>('/approvals/flows', body, auth);
export const updateFlow = (id: number, body: FlowInput) => apiClient.put<Flow>(`/approvals/flows/${id}`, body, auth);
export const setFlowActive = (id: number, isActive: boolean) => apiClient.patch<{ id: number; isActive: boolean }>(`/approvals/flows/${id}/active`, { isActive }, auth);
export const deleteFlow = (id: number) => apiClient.delete<{ id: number }>(`/approvals/flows/${id}`, auth);
export const previewChain = (body: { requestType: string; employeeId: number; facts?: Record<string, unknown>; flow?: FlowInput | null }) =>
  apiClient.post<Preview>('/approvals/flows/preview', body, auth);
export const getCoverage = (requestType: string, subOrgId?: number | null) =>
  apiClient.get<Coverage>('/approvals/coverage', { requestType, subOrgId: subOrgId ?? undefined }, auth);

export const getInboxCount = () => apiClient.get<{ pending: number }>('/approvals/inbox/count', undefined, auth);
export const getRequest = (id: number) => apiClient.get<RequestDetail>(`/approvals/requests/${id}`, undefined, auth);
export const decide = (id: number, decision: 'approve' | 'reject', note?: string, extra?: Record<string, unknown>) => apiClient.post<{ status: string }>(`/approvals/requests/${id}/decide`, { decision, note, extra }, auth);
/** Several requests at once (at most 50); each is decided on its own and reported back. */
export const bulkDecide = (ids: number[], decision: 'approve' | 'reject', note?: string) =>
  apiClient.post<{ results: Array<{ id: number; ok: boolean; status?: string; message?: string }>; succeeded: number; failed: number }>('/approvals/requests/bulk-decide', { ids, decision, note }, auth);
/** Approves every request of one type waiting for the signed-in person now (their own decision, never an admin override). `more`: some are still left. */
export const approveAllWaiting = (requestType: string, kind?: string) =>
  apiClient.post<{ results: Array<{ id: number; ok: boolean; status?: string; message?: string }>; succeeded: number; failed: number; more: boolean }>('/approvals/requests/approve-all-waiting', { requestType, kind }, auth);
export const sendBack = (id: number, note: string) => apiClient.post(`/approvals/requests/${id}/send-back`, { note }, auth);
export const withdraw = (id: number) => apiClient.post(`/approvals/requests/${id}/withdraw`, {}, auth);
export const resubmit = (id: number) => apiClient.post(`/approvals/requests/${id}/resubmit`, {}, auth);
/** Org admin: deletes the request and undoes what it changed. Cannot be undone. */
export const remove = (id: number, reason?: string) => apiClient.post(`/approvals/requests/${id}/delete`, { reason }, auth);
export const reassign = (id: number, employeeId: number) => apiClient.post(`/approvals/requests/${id}/reassign`, { employeeId }, auth);

export const myDelegations = () => apiClient.get<Delegation[]>('/approvals/delegations/me', undefined, auth);
export const allDelegations = () => apiClient.get<Delegation[]>('/approvals/delegations', undefined, auth);
export const setMyDelegation = (body: { delegateEmployeeId: number; startsOn: string; endsOn: string; requestTypes?: string[] }) =>
  apiClient.put<{ id: number }>('/approvals/delegations/me', body, auth);
export const clearDelegation = (id: number) => apiClient.delete<{ id: number }>(`/approvals/delegations/${id}`, auth);
