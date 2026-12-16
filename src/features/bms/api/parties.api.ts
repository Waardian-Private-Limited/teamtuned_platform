import { apiClient } from '@/lib/apiClient';

/** What a party is to the company. A party may be several (a contractor who also supplies). */
export type PartyTag = 'customer' | 'contractor' | 'consultant' | 'lab' | 'supplier';

export interface PartyPerson { id?: number; name: string; designation: string | null; phone: string | null; email: string | null }
export interface PartySite { site_id: number; name?: string; code?: string | null; labour_contractor_id?: number | null }

export interface PartyRow {
  id: number; name: string; legal_name: string | null; tags: PartyTag[]; work_types: string[];
  gstin: string | null; pan: string | null; phone: string | null; email: string | null; address: string | null; notes: string | null;
  status: 'active' | 'inactive'; site_count: number; people_count: number;
}
export interface Party extends PartyRow { people: PartyPerson[]; sites: PartySite[] }

export interface PartyBody {
  name: string; legal_name?: string | null; tags: PartyTag[]; work_types: string[]; gstin?: string | null; pan?: string | null;
  phone?: string | null; email?: string | null; address?: string | null; notes?: string | null;
  people: Omit<PartyPerson, 'id'>[]; sites: { site_id: number; labour_contractor_id?: number | null }[];
}

export interface PartiesMeta { tags: PartyTag[]; work_types: string[]; sites: { id: number; name: string; code: string | null }[]; can: { setup: boolean } }

const B = '/bms/parties';
const auth = { withAuth: true };

export const meta = () => apiClient.get<PartiesMeta>(`${B}/meta`, undefined, auth);
export const list = (q: { q?: string; tag?: PartyTag | null; status?: 'active' | 'inactive' | null; page?: number; site_id?: number | null }) =>
  apiClient.get<{ items: PartyRow[]; total: number; page: number; page_size: number }>(B,
    Object.fromEntries(Object.entries({ ...q, page_size: 50 }).filter(([, v]) => v !== undefined && v !== null && v !== '')), auth);
export const get = (id: number) => apiClient.get<Party>(`${B}/${id}`, undefined, auth);
export const create = (body: PartyBody) => apiClient.post<Party>(B, body, auth);
export const update = (id: number, body: PartyBody) => apiClient.put<Party>(`${B}/${id}`, body, auth);
export const setStatus = (id: number, status: 'active' | 'inactive') => apiClient.post<Party>(`${B}/${id}/status`, { status }, auth);
export const importLabour = () => apiClient.post<{ added: number; skipped: number }>(`${B}/import-labour`, {}, auth);
