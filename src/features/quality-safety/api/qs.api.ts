import { apiClient } from '@/lib/apiClient';
import type { ExportJobDto } from '@/features/downloads/types/downloads.dto';
import type {
  QsCaseDetail, QsDashboard, QsDashboardQuery, QsFormBody, QsIssueInput, QsKind, QsList, QsListName, QsListQuery, QsMeta, QsPerson, QsPhoto,
  QsSettings, QsSiteSettings, QsSiteSettingsBody, QsSites, QsStepPlace, QsSummary,
} from '../types/qs.types';

const B = '/data-collection/cases';
const auth = { withAuth: true };

type Query = Record<string, string | number | boolean | undefined | null>;
/** Drops empty values so the URL carries only the filters in use. */
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)) as Query;

const listQuery = (q: Omit<QsListQuery, 'kind'> & { kind?: QsKind | null }) => clean({
  kind: q.kind, view: q.view, status: q.status, overdue: q.overdue ? 1 : undefined, site_id: q.site_id, contractor_id: q.contractor_id,
  location_id: q.location_id, category: q.category, from: q.from, to: q.to, q: q.q, page: q.page, page_size: q.page_size,
});

export const sites = () => apiClient.get<QsSites>(`${B}/sites`, undefined, auth);
/** Every kind's form, lists and extra fields; with a site also its layout, agencies, default assignee and approval chain. */
export const meta = (siteId?: number | null) => apiClient.get<QsMeta>(`${B}/meta`, clean({ site_id: siteId }), auth);
export const people = (q: string, siteId?: number | null) => apiClient.get<{ items: QsPerson[] }>(`${B}/people`, clean({ q, site_id: siteId }), auth);
export const summary = () => apiClient.get<QsSummary>(`${B}/summary`, undefined, auth);

export const list = (q: QsListQuery) => apiClient.get<QsList>(B, listQuery(q), auth);
/** Every kind at once: what is due for me (`view: 'due'`) in My forms. */
export const listAll = (q: Omit<QsListQuery, 'kind'>) => apiClient.get<QsList>(B, listQuery(q), auth);
export const get = (id: number) => apiClient.get<QsCaseDetail>(`${B}/${id}`, undefined, auth);
// Every step body also takes the phone's place and time (`geo`, `captured_at`): see useStepPlace.
type P = QsStepPlace;
export const raise = (body: QsIssueInput & P) => apiClient.post<QsCaseDetail>(B, body, auth);
export const update = (id: number, body: QsIssueInput & P) => apiClient.put<QsCaseDetail>(`${B}/${id}`, body, auth);

export const respond = (id: number, body: { response_text?: string; response_photos: QsPhoto[]; material_cost?: number | null; worker_cost?: number | null } & P) =>
  apiClient.post<QsCaseDetail>(`${B}/${id}/respond`, body, auth);
export const close = (id: number, body: { observation?: string; material_cost?: number | null; worker_cost?: number | null; recover_from_agency?: boolean } & P) =>
  apiClient.post<QsCaseDetail>(`${B}/${id}/close`, body, auth);
export const sendBack = (id: number, body: { reason: string; due_date?: string | null } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/send-back`, body, auth);
/** Fix & close: an open record gets the work and closes; one waiting for approval closes past its remaining levels. */
export const fixClose = (id: number, body: { reason: string; response_text?: string; response_photos?: QsPhoto[]; observation?: string; material_cost?: number | null; worker_cost?: number | null } & P) =>
  apiClient.post<QsCaseDetail>(`${B}/${id}/fix-close`, body, auth);
export const reassign = (id: number, body: { assigned_to?: number | null; note?: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/reassign`, body, auth);
export const changeDue = (id: number, body: { due_date: string; reason: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/due`, body, auth);
export const comment = (id: number, body: { note: string; photos?: QsPhoto[] } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/comment`, body, auth);
export const cancel = (id: number, body: { reason: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/cancel`, body, auth);
/** One record as a PDF, with before and after photos. */
export const pdf = (id: number) => apiClient<Blob>(`${B}/${id}/pdf`, { ...auth, responseType: 'blob' });

/** JPG, PNG or PDF up to 5 MB, or an MP4 / MOV video up to 30 seconds and 50 MB (`seconds` comes back). */
export const upload = (file: File | Blob, name = 'photo.jpg') => {
  const fd = new FormData();
  fd.append('file', file, (file as File).name || name);
  return apiClient.post<QsPhoto>(`${B}/attachments`, fd, auth);
};

export const dashboard = (q: QsDashboardQuery) => apiClient.get<QsDashboard>(`${B}/dashboard`, clean({ kind: q.kind, site_id: q.site_id, from: q.from, to: q.to }), auth);

export const settings = () => apiClient.get<QsSettings>(`${B}/settings`, undefined, auth);
/** `names: []` puts the list back to the built-in defaults. */
export const saveList = (kind: QsKind, name: QsListName, names: string[]) => apiClient.put<QsSettings>(`${B}/settings/lists/${kind}/${name}`, { names }, auth);
/** One kind's form: fields, photo and video rules, default due days. What is left out keeps its default. */
export const saveForm = (kind: QsKind, body: QsFormBody) => apiClient.put<QsSettings>(`${B}/settings/forms/${kind}`, body, auth);
export const siteSettings = (siteId: number) => apiClient.get<QsSiteSettings>(`${B}/settings/sites/${siteId}`, undefined, auth);
/** Default people and the approval levels of one site, all kinds at once. */
export const saveSiteSettings = (siteId: number, body: QsSiteSettingsBody) =>
  apiClient.put<QsSiteSettings>(`${B}/settings/sites/${siteId}`, body, auth);

/** The register as a file, built in the background: track the job in the Download Centre. */
export const exportRegister = (q: Omit<QsListQuery, 'kind' | 'page' | 'page_size'> & { kind?: QsKind | null; format: 'pdf' | 'xlsx' }) =>
  apiClient.post<ExportJobDto>('/exports/qs-register', { ...listQuery(q), format: q.format }, auth);
