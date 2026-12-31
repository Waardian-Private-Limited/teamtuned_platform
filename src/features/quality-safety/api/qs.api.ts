import { apiClient } from '@/lib/apiClient';
import type { ExportJobDto } from '@/features/downloads/types/downloads.dto';
import type { QsBlockReason,
  QsCaseDetail, QsDashboard, QsDebitContractor, QsDebitDecision, QsDebitLabourer, QsDashboardQuery, QsFormBody, QsIssueInput, QsKind, QsList, QsListName, QsListQuery, QsMeta, QsPart, QsPerson, QsPhoto,
  QsSettings, QsSiteSettings, QsSiteSettingsBody, QsSites, QsStepPlace, QsSubtypes, QsSummary, QsRaiseResult } from '../types/qs.types';

const B = '/data-collection/cases';
const auth = { withAuth: true };

type Query = Record<string, string | number | boolean | undefined | null>;
/** Drops empty values so the URL carries only the filters in use. */
const clean = (o: Query) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== false)) as Query;

const listQuery = (q: Omit<QsListQuery, 'kind'> & { kind?: QsKind | null; domain?: QsPart | null }) => clean({
  kind: q.kind, domain: q.domain, view: q.view, status: q.status, overdue: q.overdue ? 1 : undefined, site_id: q.site_id, party_id: q.party_id,
  location_id: q.location_id, category: q.category, subcategory: q.subcategory, source: q.source, priority: q.priority, assignee_id: q.assignee_id,
  from: q.from, to: q.to, q: q.q, page: q.page, page_size: q.page_size,
});

export const sites = () => apiClient.get<QsSites>(`${B}/sites`, undefined, auth);
/** Every kind's form, lists and extra fields; with a site also its layout, agencies, default assignee and approval chain. */
export const meta = (siteId?: number | null) => apiClient.get<QsMeta>(`${B}/meta`, clean({ site_id: siteId }), auth);
/** With a site: only the people working at it, or with `anyone` everyone (the site's people first). */
export const people = (q: string, siteId?: number | null, anyone?: boolean) =>
  apiClient.get<{ items: QsPerson[] }>(`${B}/people`, clean({ q, site_id: siteId, anyone: anyone ? '1' : undefined }), auth);
export const summary = () => apiClient.get<QsSummary>(`${B}/summary`, undefined, auth);
/** Debit picker (Safety): labour contractors at the site. `listed` false: the list is hidden, only names matching `q` (3 letters) come back. */
export const debitContractors = (siteId: number, q = '') => apiClient.get<{ listed?: boolean; items: QsDebitContractor[] }>(`${B}/debit/contractors`, clean({ site_id: siteId, q }), auth);
/** Debit picker (Safety): one contractor's active labourers at the site (100 max), searched by name or code. */
export const debitLabourers = (siteId: number, contractorId: number, q = '') =>
  apiClient.get<{ listed?: boolean; items: QsDebitLabourer[] }>(`${B}/debit/labourers`, clean({ site_id: siteId, contractor_id: contractorId, q }), auth);

export const list = (q: QsListQuery) => apiClient.get<QsList>(B, listQuery(q), auth);
/** Every kind at once: what is due for me (`view: 'due'`) in My forms. */
export const listAll = (q: Omit<QsListQuery, 'kind'>) => apiClient.get<QsList>(B, listQuery(q), auth);
export const get = (id: number) => apiClient.get<QsCaseDetail>(`${B}/${id}`, undefined, auth);
// Every step body also takes the phone's place and time (`geo`, `captured_at`): see useStepPlace.
type P = QsStepPlace;
export const raise = (body: QsIssueInput & P) => apiClient.post<QsCaseDetail>(B, body, auth);
/** Several records at once, each with its own `client_uuid`: one result per item, some may be refused. */
export const raiseMany = (items: (QsIssueInput & P)[]) => apiClient.post<{ items: QsRaiseResult[] }>(`${B}/batch`, { items }, auth);
export const update = (id: number, body: QsIssueInput & P) => apiClient.put<QsCaseDetail>(`${B}/${id}`, body, auth);

export const respond = (id: number, body: { response_text?: string; response_photos: QsPhoto[]; material_cost?: number | null; worker_cost?: number | null } & P) =>
  apiClient.post<QsCaseDetail>(`${B}/${id}/respond`, body, auth);
export const close = (id: number, body: { observation?: string; material_cost?: number | null; worker_cost?: number | null; recover_from_agency?: boolean; debit_decision?: QsDebitDecision } & P) =>
  apiClient.post<QsCaseDetail>(`${B}/${id}/close`, body, auth);
export const sendBack = (id: number, body: { reason: string; due_date?: string | null } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/send-back`, body, auth);
/** Fix & close: an open record gets the work and closes; one waiting for approval closes past its remaining levels. */
export const fixClose = (id: number, body: { reason: string; response_text?: string; response_photos?: QsPhoto[]; observation?: string; material_cost?: number | null; worker_cost?: number | null; debit_decision?: QsDebitDecision } & P) =>
  apiClient.post<QsCaseDetail>(`${B}/${id}/fix-close`, body, auth);
/** Debit or Park on a closed record whose debits still wait or are parked. */
export const decideDebit = (id: number, body: { decision: QsDebitDecision; note?: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/debit-decision`, body, auth);
/** `assignees: []` makes it open to the site again (only before a response). */
export const reassign = (id: number, body: { assignees: number[]; note?: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/reassign`, body, auth);
export const changeDue = (id: number, body: { due_date: string; reason: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/due`, body, auth);
/** "Can't do it now": why, photos and the date suggested. Whoever may move the due date answers with decideTime. */
export const askTime = (id: number, body: { reason_type: QsBlockReason; note?: string; photos: QsPhoto[]; due_date: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/time-request`, body, auth);
export const decideTime = (id: number, body: { decision: 'approve' | 'decline'; due_date?: string; note?: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/time-request/decide`, body, auth);
export const withdrawTime = (id: number, body: P) => apiClient.post<QsCaseDetail>(`${B}/${id}/time-request/withdraw`, body, auth);
export const comment = (id: number, body: { note: string; photos?: QsPhoto[] } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/comment`, body, auth);
/** A safety NCR from a safety observation (same place, issue, photos and people); returns the new NCR. */
export const raiseNcr = (id: number, body: { reason: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/raise-ncr`, body, auth);
export const cancel = (id: number, body: { reason: string } & P) => apiClient.post<QsCaseDetail>(`${B}/${id}/cancel`, body, auth);
/** The person who sent the work takes it back before any level approves it: the record reopens with the response cleared. */
/** The sender corrects the work they sent (photos, words, costs) before any level approves it. */
export const editResponse = (id: number, body: { response_text?: string; response_photos: QsPhoto[]; material_cost?: number | null; worker_cost?: number | null } & P) =>
  apiClient.put<QsCaseDetail>(`${B}/${id}/response`, body, auth);
export const withdraw = (id: number, body: P = {}) => apiClient.post<QsCaseDetail>(`${B}/${id}/withdraw`, body, auth);
/** One record as a PDF, with before and after photos. */
export const pdf = (id: number) => apiClient<Blob>(`${B}/${id}/pdf`, { ...auth, responseType: 'blob' });

/** JPG, PNG or PDF up to 5 MB, or an MP4 / MOV video up to 30 seconds and 50 MB (`seconds` comes back). */
export const upload = (file: File | Blob, name = 'photo.jpg') => {
  const fd = new FormData();
  fd.append('file', file, (file as File).name || name);
  return apiClient.post<QsPhoto>(`${B}/attachments`, fd, auth);
};

export const dashboard = (q: QsDashboardQuery) => apiClient.get<QsDashboard>(`${B}/dashboard`, clean({ kind: q.kind, domain: q.domain, site_id: q.site_id, from: q.from, to: q.to, source: q.source }), auth);

export const settings = () => apiClient.get<QsSettings>(`${B}/settings`, undefined, auth);
/** `names: []` puts the list back to the built-in defaults. */
export const saveList = (kind: QsKind, name: QsListName, names: string[]) => apiClient.put<QsSettings>(`${B}/settings/lists/${kind}/${name}`, { names }, auth);
/** A kind's sub-types by type; replaces the whole map. `{}` puts them back to the built-in defaults. */
export const saveSubtypes = (kind: QsKind, subtypes: QsSubtypes) => apiClient.put<QsSettings>(`${B}/settings/lists/${kind}/subcategory`, { subtypes }, auth);
/** One kind's form: fields, photo and video rules, default due days. What is left out keeps its default. */
export const saveForm = (kind: QsKind, body: QsFormBody) => apiClient.put<QsSettings>(`${B}/settings/forms/${kind}`, body, auth);
export const siteSettings = (siteId: number) => apiClient.get<QsSiteSettings>(`${B}/settings/sites/${siteId}`, undefined, auth);
/** Default people and the approval levels of one site, for the kinds sent (one BMS part at a time). */
export const saveSiteSettings = (siteId: number, body: QsSiteSettingsBody) =>
  apiClient.put<QsSiteSettings>(`${B}/settings/sites/${siteId}`, body, auth);

/** Copies one site's saved approval levels of one kind to other kinds and/or sites; each target's levels are replaced. */
export const copyLevels = (body: { from_site_id: number; from_kind: QsKind; to_kinds: QsKind[]; to_site_ids: number[] | 'all' }) =>
  apiClient.post<{ copied: number; sites: number; kinds: QsKind[]; dropped_conditions: number }>(`${B}/settings/approvals/copy`, body, auth);

type RegisterQuery = Omit<QsListQuery, 'kind' | 'page' | 'page_size'> & { kind?: QsKind | null; domain?: QsPart | null };
/** How many records an export with these filters holds. */
export const countRegister = (q: RegisterQuery) => apiClient.get<QsList>(B, listQuery({ ...q, page: 1, page_size: 1 }), auth);
/** The register as a file, built in the background: track the job in the Download Centre. */
export const exportRegister = (q: RegisterQuery & { format: 'pdf' | 'xlsx'; photos?: boolean }) =>
  apiClient.post<ExportJobDto>('/exports/qs-register', { ...listQuery(q), format: q.format, photos: q.photos }, auth);
